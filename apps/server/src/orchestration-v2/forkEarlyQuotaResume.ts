import { CommandId, MessageId, RunId, type ThreadId } from "@t3tools/contracts/baseSchemas";
import type { HostPowerSnapshot } from "@t3tools/contracts/background";
import type {
  OrchestrationV2AppThread,
  OrchestrationV2Command,
  OrchestrationV2ProviderFailure,
  OrchestrationV2Run,
  OrchestrationV2TurnItem,
} from "@t3tools/contracts/orchestrationV2";
import type {
  ServerProviderUsageLimits,
  ServerProviderUsageWindow,
} from "@t3tools/contracts/providerUsageLimits";
import type { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import type { ServerProvider } from "@t3tools/contracts/server";
import { usageReports } from "@t3tools/provider-core/server/usageLimits";
import type { ResolvedBackgroundActivitySettings } from "@t3tools/shared/backgroundActivitySettings";
import { forkQuotaAccountId } from "@t3tools/shared/forkAccountFingerprintEmail";
import { modelSelectionsEqual } from "@t3tools/shared/model";
import { exhaustedUsageWindow } from "@t3tools/shared/usageLimits";
import * as Context from "effect/Context";
import * as DateTime from "effect/DateTime";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import type * as ProviderInstanceRegistry from "../provider/ProviderInstanceRegistry.ts";
import type * as ProjectionStore from "./ProjectionStore.ts";

const MINUTE_MS = 60_000;
const EARLY_RESUME_PREFIX = "limit-resume-early:";
/** Providers can report the old usage for a moment after they refuse a turn. */
export const READING_GRACE_MS = 2 * MINUTE_MS;
/** An older reading does not show which account is signed in now. */
const CURRENT_READING_MS = MINUTE_MS;
const CURRENT_READ_RETRY_MS = 5 * MINUTE_MS;
const NEAR_RESET_MS = 10 * MINUTE_MS;
const SAME_RESET_MS = 5 * MINUTE_MS;

/** The command the server itself sends before the scheduled reset. No client input can set it. */
export const AllowedEarlyResume = Context.Reference<{
  readonly commandId: CommandId;
  /** Whether the provider is still signed in to the same account, with included quota left. */
  readonly stillFree: Effect.Effect<boolean>;
} | null>("t3/orchestration-v2/ForkAllowedEarlyResume", { defaultValue: () => null });

type LimitRecovery = NonNullable<OrchestrationV2AppThread["limitRecovery"]>;

const isOwnSnooze = (recovery: LimitRecovery, snoozedMs: number) =>
  recovery.snooze === true && snoozedMs === Date.parse(recovery.resetAt);

/**
 * Whether this is the server's early resume and the thread still allows it. The orchestrator asks
 * while it holds the thread's lock, so a snooze, model, sign-in or quota that changed since then wins.
 */
export const allowsEarlyResume = Effect.fnUntraced(function* (
  command: Pick<OrchestrationV2Command, "commandId">,
  thread: Pick<OrchestrationV2AppThread, "limitRecovery" | "modelSelection" | "snoozedUntil">,
  run: Pick<OrchestrationV2Run, "modelSelection"> | null,
  now: DateTime.Utc,
) {
  const allowed = yield* AllowedEarlyResume;
  if (allowed?.commandId !== command.commandId || run === null) return false;
  if (!(yield* allowed.stillFree)) return false;
  if (!thread.limitRecovery || !modelSelectionsEqual(thread.modelSelection, run.modelSelection))
    return false;
  const snoozedMs = thread.snoozedUntil == null ? 0 : DateTime.toEpochMillis(thread.snoozedUntil);
  return snoozedMs <= DateTime.toEpochMillis(now) || isOwnSnooze(thread.limitRecovery, snoozedMs);
});

export type LimitedThread = ProjectionStore.ProjectionLimitRecoveryCandidate & {
  readonly latestRunModel: string;
};

export interface WaitingThread {
  readonly thread: LimitedThread;
  readonly recovery: LimitRecovery;
  readonly runId: RunId;
  readonly resetMs: number;
  readonly stoppedMs: number;
}

/** The thread when it waits for a future scheduled reset and no user choice holds it back. */
export function waitingThread(thread: LimitedThread, nowMs: number): WaitingThread | null {
  const recovery = thread.limitRecovery;
  if (
    !recovery?.autoResume ||
    !thread.latestRunId ||
    recovery.runId !== thread.latestRunId ||
    recovery.resetAt !== thread.usageLimitResetAt ||
    thread.refusedContinuationOfRunId !== undefined
  )
    return null;
  const resetMs = Date.parse(recovery.resetAt);
  if (!(resetMs > nowMs)) return null;
  const snoozedMs = thread.snoozedUntil == null ? 0 : DateTime.toEpochMillis(thread.snoozedUntil);
  if (snoozedMs > nowMs && !isOwnSnooze(recovery, snoozedMs)) return null;
  return {
    thread,
    recovery,
    runId: thread.latestRunId,
    resetMs,
    stoppedMs: DateTime.toEpochMillis(
      thread.latestRunCompletedAt ?? thread.latestRunRequestedAt ?? thread.updatedAt,
    ),
  };
}

export interface QuotaReading {
  readonly atMs: number;
  /** The last complete reading, then the published limits with any newer partial update. */
  readonly limits: ReadonlyArray<ServerProviderUsageLimits>;
}

/** The account a provider or one of its readings belongs to; undefined when nothing names it. */
export const quotaAccount = (provider: ServerProvider, limits = provider.usageLimits) =>
  forkQuotaAccountId({
    driver: provider.driver,
    email: provider.auth.email,
    workspaceId: provider.auth.workspaceId,
    usageLimits: limits,
  });

/** Whether this server can read the plan limits that stopped the provider's own threads. */
export const readsOwnQuota = (provider: ServerProvider) =>
  provider.enabled &&
  provider.auth.status !== "unauthenticated" &&
  provider.auth.endpoint === undefined &&
  provider.auth.endpointUnknown !== true &&
  provider.usageLimits?.needsUsageAccess !== true &&
  provider.usageLimits?.unavailable?.reason !== "unsupported";

/** The newest complete, successful reading of the account, from any instance signed in to it. */
export function latestQuotaReading(
  provider: ServerProvider,
  providers: ReadonlyArray<ServerProvider>,
  account: string,
): QuotaReading | null {
  let latest: QuotaReading | null = null;
  for (const candidate of providers) {
    if (candidate.instanceId !== provider.instanceId && !readsOwnQuota(candidate)) continue;
    const limits = usageReports(candidate).find((report) => !report.partial)?.usageLimits;
    if (!limits?.windows.length || limits.unavailable || limits.needsUsageAccess) continue;
    if (quotaAccount(candidate, limits) !== account) continue;
    const atMs = Date.parse(limits.checkedAt);
    if (!(atMs > (latest?.atMs ?? 0))) continue;
    latest = {
      atMs,
      limits: candidate.usageLimits ? [limits, candidate.usageLimits] : [limits],
    };
  }
  return latest;
}

// Providers can stop a run just below 100%.
const isSpent = (window: ServerProviderUsageWindow) => window.usedPercent > 95;

/** A window that crept just below its limit has not reset; one that did starts near empty. */
const REFILLED_PERCENT = 50;

const isBlocked = (
  { thread }: WaitingThread,
  provider: ServerProvider,
  limits: ServerProviderUsageLimits,
  nowMs: number,
) =>
  exhaustedUsageWindow({ ...provider, usageLimits: limits }, nowMs, thread.latestRunModel) !==
  undefined;

/** Whether the window, once spent, would stop the thread's model. */
const limitsThread = (
  waiting: WaitingThread,
  provider: ServerProvider,
  limits: ServerProviderUsageLimits,
  window: ServerProviderUsageWindow,
  nowMs: number,
) => {
  const windows = limits.windows.map((other) => ({
    ...other,
    usedPercent: other === window ? 100 : 0,
  }));
  return isBlocked(waiting, provider, { ...limits, windows }, nowMs);
};

/**
 * The windows with only their included quota. Paid use can continue past a spent window, but only
 * the user may choose that. A reset time that has passed does not show that the window refilled.
 */
const includedQuota = (limits: ServerProviderUsageLimits): ServerProviderUsageLimits => ({
  ...limits,
  windows: limits.windows.map(({ overageAllowed: _paid, resetsAt: _passes, ...window }) => ({
    ...window,
    usedPercent: isSpent(window) ? 100 : window.usedPercent,
  })),
});

const endsAtReset = (window: ServerProviderUsageWindow, resetMs: number) =>
  window.resetsAt !== undefined && Math.abs(Date.parse(window.resetsAt) - resetMs) <= SAME_RESET_MS;

export interface StopEvidence {
  /** The windows that stopped the thread. */
  readonly spent: ReadonlySet<string>;
  /** Every window that can stop it. */
  readonly all: ReadonlySet<string>;
}

/**
 * The windows that stopped the thread, once a reading of the account that hit the limit shows
 * them spent until the scheduled reset.
 */
export function findStopEvidence(
  waiting: WaitingThread,
  provider: ServerProvider,
  account: string,
  reading: QuotaReading | null,
  nowMs: number,
): StopEvidence | null {
  const published =
    provider.usageLimits && quotaAccount(provider) === account ? [provider.usageLimits] : [];
  for (const limits of [...(reading?.limits ?? []), ...published]) {
    const spent = limits.windows.filter(
      (window) =>
        isSpent(window) &&
        endsAtReset(window, waiting.resetMs) &&
        limitsThread(waiting, provider, limits, window, nowMs),
    );
    if (spent.length === 0) continue;
    const free = includedQuota(limits);
    return {
      spent: new Set(spent.map(({ id }) => id)),
      all: new Set(
        free.windows
          .filter((window) => limitsThread(waiting, provider, free, window, nowMs))
          .map(({ id }) => id),
      ),
    };
  }
  return null;
}

/**
 * Whether the windows that stopped the thread are reported refilled, and every window that can
 * stop it is reported with allowance left that costs nothing extra.
 */
export function quotaReturned(
  waiting: WaitingThread,
  provider: ServerProvider,
  { spent, all }: StopEvidence,
  reading: QuotaReading,
  nowMs: number,
): boolean {
  const reported = new Map(reading.limits[0]?.windows.map((window) => [window.id, window]));
  return (
    // A missing window, or one that only allows paid use, is no evidence of a reset.
    [...all].every((id) => reported.has(id)) &&
    [...spent].every((id) => {
      const window = reported.get(id);
      return (
        window !== undefined &&
        window.usedPercent <= REFILLED_PERCENT &&
        window.overageAllowed !== true
      );
    }) &&
    reading.limits.every(
      (limits) =>
        !limits.windows.some((window) => spent.has(window.id) && isSpent(window)) &&
        !isBlocked(waiting, provider, includedQuota(limits), nowMs),
    )
  );
}

/**
 * Whether the thread's own provider is signed in to the account that stopped it, and both its own
 * recent reading and the newest one from any instance show that the quota returned.
 */
export function resumesFree(
  waiting: WaitingThread,
  providers: ReadonlyArray<ServerProvider>,
  account: string,
  evidence: StopEvidence,
  nowMs: number,
): boolean {
  const provider = providers.find(
    ({ instanceId }) => instanceId === waiting.thread.providerInstanceId,
  );
  if (!provider || !readsOwnQuota(provider) || quotaAccount(provider) !== account) return false;
  const own = latestQuotaReading(provider, [provider], account);
  const newest = latestQuotaReading(provider, providers, account);
  return (
    own !== null &&
    newest !== null &&
    own.atMs >= waiting.stoppedMs + READING_GRACE_MS &&
    nowMs - own.atMs <= CURRENT_READING_MS &&
    [own, newest].every((reading) => quotaReturned(waiting, provider, evidence, reading, nowMs))
  );
}

/**
 * Whether an early resume started this run. When it hits a limit again, only the schedule applies,
 * whatever reset time the provider now names. The run's own message id shows it after a restart.
 */
export const isEarlyAttempt = (run: Pick<OrchestrationV2Run, "userMessageId">) =>
  run.userMessageId.startsWith(EARLY_RESUME_PREFIX);

const deliveryIdentity = ({ thread, runId, resetMs, recovery }: WaitingThread) =>
  `${resetMs}:${thread.id}:${runId}:${recovery.requestId ?? "legacy"}`;

export function earlyResumeCommand(waiting: WaitingThread) {
  const { thread, recovery, runId } = waiting;
  const identity = `${EARLY_RESUME_PREFIX}${deliveryIdentity(waiting)}`;
  return {
    type: "message.dispatch",
    commandId: CommandId.make(identity),
    messageId: MessageId.make(identity),
    threadId: thread.id,
    usageLimitContinuationOfRunId: runId,
    ...(recovery.requestId === undefined
      ? {}
      : { usageLimitRecoveryRequestId: recovery.requestId }),
    text: "Continue where you left off.",
    attachments: [],
    dispatchMode: { type: "start_immediately" },
    createdBy: "agent",
    creationSource: "server",
  } as const satisfies OrchestrationV2Command;
}

export interface QuotaPoll {
  readonly atMs: number;
  readonly failures: number;
}

/** When to read an account's quota next, and how many reads in a row have failed by then. */
export function nextQuotaPoll(input: {
  readonly driver: string;
  readonly waiting: ReadonlyArray<WaitingThread>;
  readonly readingAtMs: number | null;
  /** A thread still lacks a reading that shows what stopped it, or one late enough to trust. */
  readonly needsEarlyRead: boolean;
  /** Quota returned, but the reading is too old to show who is signed in now. */
  readonly needsCurrentRead: boolean;
  readonly poll: QuotaPoll | undefined;
  readonly nowMs: number;
}): { readonly dueMs: number; readonly failures: number } | null {
  const { poll } = input;
  const waiting = input.waiting.filter(({ resetMs }) => resetMs - input.nowMs > NEAR_RESET_MS);
  if (waiting.length === 0) return null;
  const stoppedMs = Math.min(...waiting.map((entry) => entry.stoppedMs));
  const readingAtMs = input.readingAtMs ?? 0;
  const failures =
    poll === undefined || readingAtMs >= poll.atMs - MINUTE_MS ? 0 : poll.failures + 1;
  // Anthropic is the strictest about automated use, so Claude is read half as often.
  const intervalMs = (input.driver === "claudeAgent" ? 30 : 15) * MINUTE_MS;
  const dueMs =
    Math.max(readingAtMs, poll?.atMs ?? 0, stoppedMs) + intervalMs * 2 ** Math.min(failures, 2);
  const recheckMs = Math.max(...waiting.map((entry) => entry.stoppedMs)) + READING_GRACE_MS;
  if (input.needsCurrentRead && failures === 0)
    return { dueMs: Math.min(dueMs, (poll?.atMs ?? 0) + CURRENT_READ_RETRY_MS), failures };
  return {
    dueMs:
      input.needsEarlyRead && (poll?.atMs ?? 0) < recheckMs ? Math.min(dueMs, recheckMs) : dueMs,
    failures,
  };
}

/** A locked screen does not pause these reads: a locked, awake computer is when they matter. */
export function hostAllowsQuotaPolls(
  host: HostPowerSnapshot,
  settings: ResolvedBackgroundActivitySettings,
): boolean {
  if (Duration.toMillis(settings.providerHealthRefreshInterval) === 0) return false;
  if (host.stale) return true;
  return !(
    host.suspended ||
    host.thermalState === "serious" ||
    host.thermalState === "critical" ||
    (settings.pauseWhenHostLowPower && host.lowPowerMode === "true") ||
    (settings.pauseWhenOnBattery && host.onBattery === "true")
  );
}

/**
 * A refused early attempt can omit the reset time or report it a little differently. The reset it
 * tried to beat is still ahead, so the failure keeps exactly that one.
 */
const keepScheduledReset = Effect.fnUntraced(function* (
  projections: StopProjections,
  input: { readonly threadId: ThreadId; readonly runId: RunId },
  failure: OrchestrationV2ProviderFailure,
) {
  const nowMs = DateTime.toEpochMillis(yield* DateTime.now);
  const recovery = (yield* projections.getThread(input.threadId)).limitRecovery;
  const scheduledMs = Date.parse(recovery?.resetAt ?? "");
  if (!recovery || !(scheduledMs > nowMs)) return failure;
  const reportedMs = Date.parse(failure.resetAt ?? "");
  if (reportedMs > nowMs && Math.abs(reportedMs - scheduledMs) > SAME_RESET_MS) return failure;
  const { runs } = yield* projections.getThreadRecords(input.threadId, ["runs"], {
    runIds: [input.runId],
  });
  return runs[0]?.usageLimitContinuationOfRunId === recovery.runId
    ? { ...failure, resetAt: recovery.resetAt }
    : failure;
});

type StopProjections = Pick<
  ProjectionStore.ProjectionStoreV2["Service"],
  "getThread" | "getThreadRecords"
>;

/**
 * Stores what an early resume must later prove with the failure itself, so a restart or a changed
 * sign-in cannot replace it: the account that hit the limit, and the reset it waits for.
 */
export const recordQuotaStop = Effect.fnUntraced(function* (
  services: {
    readonly projections: StopProjections;
    readonly instances: Pick<
      ProviderInstanceRegistry.ProviderInstanceRegistry["Service"],
      "getInstance"
    >;
  },
  input: {
    readonly threadId: ThreadId;
    readonly runId?: RunId | undefined;
    readonly providerInstanceId: ProviderInstanceId;
    /** The account the session proved it ran on. The published one can be older or newer. */
    readonly account: string | undefined;
  },
  failure: OrchestrationV2ProviderFailure,
) {
  const { runId, threadId } = input;
  if (failure.class !== "usage_limit" || runId === undefined) return failure;
  const kept = yield* keepScheduledReset(services.projections, { threadId, runId }, failure).pipe(
    Effect.orElseSucceed(() => failure),
  );
  if (input.account === undefined) return kept;
  const provider = yield* services.instances.getInstance(input.providerInstanceId).pipe(
    Effect.flatMap((instance) => instance?.snapshot.getSnapshot ?? Effect.undefined),
    // Without an account the thread waits for its schedule; the failure itself must be stored.
    Effect.catchCause(() => Effect.undefined),
  );
  return provider && readsOwnQuota(provider) && quotaAccount(provider) === input.account
    ? { ...kept, quotaAccount: input.account }
    : kept;
});

/**
 * Names the run that a refused early attempt continued: it ended before the reset that run waits
 * for. The ordinary recovery then carries an auto-resume chosen for one thread over to the
 * attempt, even when the provider now names another reset.
 */
export const keptQuotaSchedule = (
  recovery: LimitRecovery | null | undefined,
  attempt: {
    readonly continuation_of_run_id: string | null;
    readonly completed_at: string | null;
    readonly requested_at: string;
  },
): { readonly refusedContinuationOfRunId?: RunId } =>
  attempt.continuation_of_run_id !== null &&
  recovery?.runId === attempt.continuation_of_run_id &&
  Date.parse(recovery.resetAt) > Date.parse(attempt.completed_at ?? attempt.requested_at)
    ? { refusedContinuationOfRunId: RunId.make(attempt.continuation_of_run_id) }
    : {};

/** Guests of a shared thread have no use for the account hash. */
export function withoutQuotaAccount(
  item: Extract<OrchestrationV2TurnItem, { readonly type: "error" }>,
): OrchestrationV2TurnItem {
  const { quotaAccount: _account, ...failure } = item.failure;
  return { ...item, failure };
}
