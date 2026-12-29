import type { RunId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ServerProvider } from "@t3tools/contracts/server";
import { resolveServerBackgroundActivitySettings } from "@t3tools/shared/backgroundActivitySettings";
import { routineSpan } from "@t3tools/shared/observability";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Stream from "effect/Stream";
import * as BackgroundPolicy from "../background/BackgroundPolicy.ts";
import { ForkBackgroundUsageRead } from "../provider/forkBackgroundUsageRead.ts";
import * as ProviderRegistry from "../provider/ProviderRegistry.ts";
import { forkParked } from "../serverActivation.ts";
import * as ServerSettings from "../serverSettings.ts";
import * as EarlyQuota from "./forkEarlyQuotaResume.ts";
import * as Orchestrator from "./Orchestrator.ts";
import * as ProjectionStore from "./ProjectionStore.ts";
import * as ThreadManagement from "./ThreadManagementService.ts";

const PASS_INTERVAL_MS = 60_000;
const MAX_RESUMES_PER_PASS = 3;
const ATTEMPT_WATCH_MS = 10 * 60_000;

/** Resumes usage-limited threads when their quota returns before the scheduled reset. */
export const start = Effect.fn("EarlyQuotaResume.start")(function* () {
  const projections = yield* ProjectionStore.ProjectionStoreV2;
  const threads = yield* ThreadManagement.ThreadManagementService;
  const orchestrator = yield* Orchestrator.OrchestratorV2;
  const settings = yield* ServerSettings.ServerSettingsService;
  const providers = yield* ProviderRegistry.ProviderRegistry;
  const background = yield* BackgroundPolicy.BackgroundPolicy;
  const scope = yield* Effect.scope;

  let changed = true;
  let lastPassMs = 0;
  const accounts = new Map<RunId, EarlyQuota.QuotaAccount>();
  const polls = new Map<string, EarlyQuota.QuotaPoll>();
  const checked = new Set<RunId>();
  const attempted = new Set<RunId>();
  const attempts = new Map<ThreadId, number>();
  const markChanged = Effect.sync(() => {
    changed = true;
  });

  // Global auto-resume re-arms a refused attempt by itself. A choice made for one thread would be
  // lost, because it names the run the attempt continued.
  const restoreThreadChoice = Effect.fnUntraced(function* (now: DateTime.Utc, snooze: boolean) {
    const nowMs = DateTime.toEpochMillis(now);
    for (const [threadId, attemptedMs] of attempts) {
      if (nowMs - attemptedMs > ATTEMPT_WATCH_MS) attempts.delete(threadId);
      const [thread] = yield* projections.getLimitRecoveryCandidates({
        threadId,
        now,
        autoResume: false,
        snooze: false,
        activeLimitsOnly: true,
      });
      const recovery = thread?.limitRecovery;
      if (
        !thread?.latestRunId ||
        !thread.usageLimitResetAt ||
        !recovery ||
        thread.archivedAt !== null ||
        thread.settledOverride === "settled"
      )
        continue;
      const { runs } = yield* projections.getThreadRecords(threadId, ["runs"], {
        runIds: [thread.latestRunId],
      });
      const run = runs[0];
      if (!run || !EarlyQuota.isRefusedEarlyAttempt(run)) continue;
      const limitRecovery = {
        runId: thread.latestRunId,
        resetAt: thread.usageLimitResetAt,
        autoResume: true,
      };
      const commandId = EarlyQuota.restoreChoiceCommandId(threadId, thread.latestRunId);
      if (recovery.runId === run.usageLimitContinuationOfRunId && recovery.autoResume) {
        yield* orchestrator.autoArmLimitRecovery({
          commandId,
          threadId,
          limitRecovery: { ...limitRecovery, snooze },
        });
      } else if (
        // The snooze-only sweep armed the refused run first. Any other id is the user's choice.
        recovery.runId === run.id &&
        !recovery.autoResume &&
        recovery.requestId?.startsWith("limit-arm:")
      ) {
        yield* threads.dispatch({
          type: "thread.metadata.update",
          commandId,
          threadId,
          limitRecovery,
        });
      }
      attempts.delete(threadId);
    }
  });

  const resume = Effect.fnUntraced(function* (waiting: EarlyQuota.WaitingThread, nowMs: number) {
    attempted.add(waiting.runId);
    const wake = EarlyQuota.earlyWakeCommand(waiting);
    if (wake) yield* threads.dispatch(wake);
    attempts.set(waiting.thread.id, nowMs);
    yield* threads.dispatch(
      EarlyQuota.earlyResumeCommand(
        wake
          ? { ...waiting, recovery: { ...waiting.recovery, requestId: wake.commandId } }
          : waiting,
      ),
    );
  });

  // A stop allows one early attempt. A refused attempt is a new stop, which allows none.
  const allowsAttempt = Effect.fnUntraced(function* ({ thread, runId }: EarlyQuota.WaitingThread) {
    if (!checked.has(runId)) {
      const { runs } = yield* projections.getThreadRecords(thread.id, ["runs"], {
        runIds: [runId],
      });
      checked.add(runId);
      if (!runs[0] || EarlyQuota.isRefusedEarlyAttempt(runs[0])) attempted.add(runId);
    }
    return !attempted.has(runId);
  }, Effect.orElseSucceed(() => false));

  const pass = Effect.fn("EarlyQuotaResume.pass", { attributes: routineSpan })(function* () {
    const now = yield* DateTime.now;
    const nowMs = DateTime.toEpochMillis(now);
    if (!changed && nowMs - lastPassMs < PASS_INTERVAL_MS) return;
    changed = false;
    lastPassMs = nowMs;
    const preferences = yield* settings.getSettings;
    if (preferences.autoResumeLimitedThreads) attempts.clear();
    else yield* restoreThreadChoice(now, preferences.snoozeLimitedThreads);

    const candidates =
      (yield* projections.getLimitRecoveryWakeAt(now)) === null
        ? []
        : yield* projections.getLimitRecoveryCandidates({
            now,
            autoResume: false,
            snooze: false,
            includePendingResumes: true,
          });
    const waiting = candidates.flatMap((thread) => EarlyQuota.waitingThread(thread, nowMs) ?? []);
    const waitingRuns = new Set(waiting.map(({ runId }) => runId));
    for (const seen of [accounts, checked, attempted]) {
      for (const runId of seen.keys()) if (!waitingRuns.has(runId)) seen.delete(runId);
    }
    if (waiting.length === 0) {
      polls.clear();
      return;
    }

    const snapshots = yield* providers.getProviders;
    const pending = new Map<
      string,
      {
        readonly provider: ServerProvider;
        readonly readingAtMs: number | null;
        readonly waiting: Array<EarlyQuota.WaitingThread>;
        roomTooSoon: boolean;
      }
    >();
    let resumed = 0;
    for (const entry of waiting) {
      if (!(yield* allowsAttempt(entry))) continue;
      const provider = snapshots.find(
        ({ instanceId }) => instanceId === entry.thread.providerInstanceId,
      );
      if (!provider || !EarlyQuota.readsOwnQuota(provider)) continue;
      const reading = EarlyQuota.latestQuotaReading(provider, snapshots);
      const account = reading?.account ?? EarlyQuota.quotaAccount(provider);
      const stoppedAccount = accounts.get(entry.runId);
      // Another account's quota says nothing about the limit that stopped this thread.
      if (stoppedAccount && EarlyQuota.isOtherAccount(stoppedAccount, account)) continue;
      accounts.set(entry.runId, {
        driver: account.driver,
        email: stoppedAccount?.email ?? account.email,
        workspaceId: stoppedAccount?.workspaceId ?? account.workspaceId,
        fingerprint: stoppedAccount?.fingerprint ?? account.fingerprint,
      });
      const room = reading !== null && EarlyQuota.readingHasRoom(entry, provider, reading, nowMs);
      const settled =
        reading !== null && reading.atMs >= entry.stoppedMs + EarlyQuota.READING_GRACE_MS;
      if (room && settled) {
        if (resumed >= MAX_RESUMES_PER_PASS) {
          changed = true;
          continue;
        }
        resumed += 1;
        yield* resume(entry, nowMs).pipe(
          Effect.catchCause((cause) =>
            Effect.logWarning("orchestration-v2.early-quota-resume.failed", {
              threadId: entry.thread.id,
              cause,
            }),
          ),
        );
        continue;
      }
      const key = EarlyQuota.quotaAccountKey(provider);
      const group = pending.get(key) ?? {
        provider,
        readingAtMs: reading?.atMs ?? null,
        waiting: [],
        roomTooSoon: false,
      };
      group.waiting.push(entry);
      group.roomTooSoon ||= room;
      pending.set(key, group);
    }

    if (pending.size === 0) return;
    const { hostPower } = yield* background.snapshot;
    if (
      !EarlyQuota.hostAllowsQuotaPolls(
        hostPower,
        resolveServerBackgroundActivitySettings(preferences),
      )
    )
      return;
    for (const [key, group] of pending) {
      const next = EarlyQuota.nextQuotaPoll({
        driver: group.provider.driver,
        waiting: group.waiting,
        readingAtMs: group.readingAtMs,
        roomTooSoon: group.roomTooSoon,
        poll: polls.get(key),
        nowMs,
      });
      if (next === null || next.dueMs > nowMs) continue;
      polls.set(key, { atMs: nowMs, failures: next.failures });
      yield* providers.refreshUsageLimits(group.provider.instanceId, { fresh: true }).pipe(
        Effect.provideService(ForkBackgroundUsageRead, true),
        Effect.ignoreCause({ log: true }),
        Effect.andThen(markChanged),
        Effect.forkIn(scope),
      );
    }
  });

  yield* forkParked(Stream.runForEach(providers.streamChanges, () => markChanged));
  yield* forkParked(
    pass().pipe(
      Effect.catchCause((cause) =>
        Effect.logWarning("orchestration-v2.early-quota-resume.pass-failed", { cause }),
      ),
      Effect.andThen(Effect.sleep("5 seconds")),
      Effect.forever,
    ),
  );
});
