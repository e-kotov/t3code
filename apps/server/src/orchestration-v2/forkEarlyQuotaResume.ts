import { CommandId, MessageId, type RunId, type ThreadId } from "@t3tools/contracts/baseSchemas";
import type { HostPowerSnapshot } from "@t3tools/contracts/background";
import type {
  OrchestrationV2Command,
  OrchestrationV2ProviderFailure,
  OrchestrationV2Run,
} from "@t3tools/contracts/orchestrationV2";
import type {
  ServerProviderUsageLimits,
  ServerProviderUsageWindow,
} from "@t3tools/contracts/providerUsageLimits";
import type { ServerProvider } from "@t3tools/contracts/server";
import { usageReports } from "@t3tools/provider-core/server/usageLimits";
import type { ResolvedBackgroundActivitySettings } from "@t3tools/shared/backgroundActivitySettings";
import { exhaustedUsageWindow } from "@t3tools/shared/usageLimits";
import * as Context from "effect/Context";
import * as DateTime from "effect/DateTime";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import type * as ProjectionStore from "./ProjectionStore.ts";

const MINUTE_MS = 60_000;
const EARLY_RESUME_PREFIX = "limit-resume-early:";
/** Providers can report the old usage for a moment after they refuse a turn. */
export const READING_GRACE_MS = 2 * MINUTE_MS;
const NEAR_RESET_MS = 10 * MINUTE_MS;
const SAME_RESET_MS = 5 * MINUTE_MS;

/** The command the server itself sends before the scheduled reset. No client input can set it. */
export const AllowedEarlyResume = Context.Reference<CommandId | null>(
  "t3/orchestration-v2/ForkAllowedEarlyResume",
  { defaultValue: () => null },
);

export type LimitedThread = ProjectionStore.ProjectionLimitRecoveryCandidate & {
  readonly latestRunModel: string;
};

export interface WaitingThread {
  readonly thread: LimitedThread;
  readonly recovery: NonNullable<LimitedThread["limitRecovery"]>;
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
  if (snoozedMs > nowMs && !(recovery.snooze && snoozedMs === resetMs)) return null;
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

export interface QuotaAccount {
  readonly driver: string;
  readonly email?: string | undefined;
  readonly workspaceId?: string | undefined;
  readonly fingerprint?: string | undefined;
}

export interface QuotaReading {
  readonly atMs: number;
  /** The last complete reading, then the published limits with any newer partial update. */
  readonly limits: ReadonlyArray<ServerProviderUsageLimits>;
  readonly account: QuotaAccount;
}

export const quotaAccount = (
  provider: ServerProvider,
  limits = provider.usageLimits,
): QuotaAccount => ({
  driver: provider.driver,
  email: provider.auth.email?.toLowerCase(),
  workspaceId: provider.auth.workspaceId,
  fingerprint: limits?.credentialFingerprint,
});

const ACCOUNT_IDS = ["email", "workspaceId", "fingerprint"] as const;

/** Both name the account, and nothing they both name differs. */
export const isSameAccount = (a: QuotaAccount, b: QuotaAccount) => {
  const shared = ACCOUNT_IDS.filter((id) => a[id] !== undefined && b[id] !== undefined);
  return a.driver === b.driver && shared.length > 0 && shared.every((id) => a[id] === b[id]);
};

export const quotaAccountKey = (provider: ServerProvider) =>
  JSON.stringify([
    provider.driver,
    provider.auth.email?.toLowerCase() ?? `instance:${provider.instanceId}`,
    provider.auth.workspaceId ?? null,
  ]);

/** Whether this server can read the plan limits that stopped the provider's own threads. */
export const readsOwnQuota = (provider: ServerProvider) =>
  provider.enabled &&
  provider.auth.status !== "unauthenticated" &&
  provider.auth.endpoint === undefined &&
  provider.auth.endpointUnknown !== true &&
  provider.usageLimits?.needsUsageAccess !== true &&
  provider.usageLimits?.unavailable?.reason !== "unsupported";

/** The newest complete, successful reading of the provider's account, from any instance on it. */
export function latestQuotaReading(
  provider: ServerProvider,
  providers: ReadonlyArray<ServerProvider>,
): QuotaReading | null {
  let latest: QuotaReading | null = null;
  for (const candidate of providers) {
    if (
      candidate.instanceId !== provider.instanceId &&
      (!readsOwnQuota(candidate) || quotaAccountKey(candidate) !== quotaAccountKey(provider))
    )
      continue;
    const limits = usageReports(candidate).find((report) => !report.partial)?.usageLimits;
    if (!limits?.windows.length || limits.unavailable || limits.needsUsageAccess) continue;
    const atMs = Date.parse(limits.checkedAt);
    if (!(atMs > (latest?.atMs ?? 0))) continue;
    latest = {
      atMs,
      limits: candidate.usageLimits ? [limits, candidate.usageLimits] : [limits],
      account: quotaAccount(candidate, limits),
    };
  }
  return latest;
}

const isBlocked = (
  { thread }: WaitingThread,
  provider: ServerProvider,
  limits: ServerProviderUsageLimits,
  nowMs: number,
) =>
  exhaustedUsageWindow({ ...provider, usageLimits: limits }, nowMs, thread.latestRunModel) !==
  undefined;

// Providers can stop a run just below 100%.
const isSpent = (window: ServerProviderUsageWindow) => window.usedPercent > 95;

const endsAtReset = (window: ServerProviderUsageWindow, resetMs: number) =>
  window.resetsAt !== undefined &&
  Math.abs(Date.parse(window.resetsAt) - resetMs) <= SAME_RESET_MS;

export interface StoppingQuota {
  readonly account: QuotaAccount;
  readonly windowIds: ReadonlySet<string>;
}

/**
 * The account and windows that stopped the thread, once a reading shows them spent until the
 * scheduled reset. The matching reset time ties the reading to the account that hit the limit.
 */
export function findStoppingQuota(
  waiting: WaitingThread,
  provider: ServerProvider,
  reading: QuotaReading | null,
  nowMs: number,
): StoppingQuota | null {
  const sources = [
    ...(reading?.limits.map((limits) => ({ limits, account: reading.account })) ?? []),
    ...(provider.usageLimits
      ? [{ limits: provider.usageLimits, account: quotaAccount(provider) }]
      : []),
  ];
  for (const { limits, account } of sources) {
    const windowIds = limits.windows
      .filter(
        (window) =>
          isSpent(window) &&
          endsAtReset(window, waiting.resetMs) &&
          isBlocked(
            waiting,
            provider,
            {
              ...limits,
              windows: limits.windows.map((other) => ({
                ...other,
                usedPercent: other === window ? 100 : 0,
              })),
            },
            nowMs,
          ),
      )
      .map(({ id }) => id);
    if (windowIds.length > 0) return { account, windowIds: new Set(windowIds) };
  }
  return null;
}

/** Whether the windows that stopped the thread are reported as refilled and nothing else blocks it. */
export function quotaReturned(
  waiting: WaitingThread,
  provider: ServerProvider,
  stopping: StoppingQuota,
  reading: QuotaReading,
  nowMs: number,
): boolean {
  if (!isSameAccount(stopping.account, reading.account)) return false;
  const [complete] = reading.limits;
  // A missing window, or one that only allows paid use, is no evidence of a reset.
  const refilled = [...stopping.windowIds].every((id) =>
    complete?.windows.some(
      (window) => window.id === id && !isSpent(window) && window.overageAllowed !== true,
    ),
  );
  return (
    refilled &&
    reading.limits.every(
      (limits) =>
        !limits.windows.some((window) => stopping.windowIds.has(window.id) && isSpent(window)) &&
        !isBlocked(waiting, provider, limits, nowMs),
    )
  );
}

/**
 * Whether the run was an early attempt at the same reset it now waits for. The quota had not
 * reset, however long the attempt lasted, so only the schedule applies. The run's own message id
 * holds the reset, which survives a restart.
 */
export const isRefusedEarlyAttempt = (
  run: Pick<OrchestrationV2Run, "userMessageId" | "usageLimitContinuationOfRunId">,
  resetAt: string,
) =>
  run.usageLimitContinuationOfRunId !== undefined &&
  run.userMessageId.startsWith(EARLY_RESUME_PREFIX) &&
  Math.abs(
    Number.parseInt(run.userMessageId.slice(EARLY_RESUME_PREFIX.length), 10) - Date.parse(resetAt),
  ) <= SAME_RESET_MS;

const deliveryIdentity = ({ thread, runId, resetMs, recovery }: WaitingThread) =>
  `${resetMs}:${thread.id}:${runId}:${recovery.requestId ?? "legacy"}`;

/** Clears the snooze T3 set for this reset; null when the thread is not snoozed. */
export function earlyWakeCommand(waiting: WaitingThread) {
  const { thread, recovery, runId } = waiting;
  if (thread.snoozedUntil == null || !recovery.snooze) return null;
  return {
    type: "thread.metadata.update",
    commandId: CommandId.make(`limit-early-wake:${deliveryIdentity(waiting)}`),
    threadId: thread.id,
    limitRecovery: { runId, resetAt: recovery.resetAt, snooze: false },
  } as const satisfies OrchestrationV2Command;
}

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

export const restoreChoiceCommandId = (threadId: ThreadId, runId: RunId) =>
  CommandId.make(`limit-early-restore:${threadId}:${runId}`);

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
 * A refused early attempt can omit the reset time. The scheduled reset it tried to beat is still
 * ahead, so the failure keeps it.
 */
export const keepScheduledQuotaReset = Effect.fnUntraced(
  function* (
    projections: Pick<
      ProjectionStore.ProjectionStoreV2["Service"],
      "getThread" | "getThreadRecords"
    >,
    input: { readonly threadId: ThreadId; readonly runId?: RunId | undefined },
    failure: OrchestrationV2ProviderFailure,
  ) {
    if (failure.class !== "usage_limit" || input.runId === undefined) return failure;
    const nowMs = DateTime.toEpochMillis(yield* DateTime.now);
    if (failure.resetAt != null && Date.parse(failure.resetAt) > nowMs) return failure;
    const recovery = (yield* projections.getThread(input.threadId)).limitRecovery;
    if (!recovery || !(Date.parse(recovery.resetAt) > nowMs)) return failure;
    const { runs } = yield* projections.getThreadRecords(input.threadId, ["runs"], {
      runIds: [input.runId],
    });
    return runs[0]?.usageLimitContinuationOfRunId === recovery.runId
      ? { ...failure, resetAt: recovery.resetAt }
      : failure;
  },
  (effect, _projections, _input, failure) => effect.pipe(Effect.orElseSucceed(() => failure)),
);
