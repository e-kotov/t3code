import type { RunId } from "@t3tools/contracts/baseSchemas";
import type { ModelSelection } from "@t3tools/contracts/modelSelection";
import type { ServerProvider } from "@t3tools/contracts/server";
import { resolveServerBackgroundActivitySettings } from "@t3tools/shared/backgroundActivitySettings";
import { modelSelectionsEqual } from "@t3tools/shared/model";
import { routineSpan } from "@t3tools/shared/observability";
import { latestRootProviderFailure } from "@t3tools/shared/orchestrationV2ThreadError";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Stream from "effect/Stream";
import * as BackgroundPolicy from "../background/BackgroundPolicy.ts";
import { ForkBackgroundUsageRead } from "../provider/forkBackgroundUsageRead.ts";
import * as ProviderRegistry from "../provider/ProviderRegistry.ts";
import { forkParked } from "../serverActivation.ts";
import * as ServerSettings from "../serverSettings.ts";
import * as EarlyQuota from "./forkEarlyQuotaResume.ts";
import * as ProjectionStore from "./ProjectionStore.ts";
import * as ThreadManagement from "./ThreadManagementService.ts";

const PASS_INTERVAL_MS = 60_000;
const MAX_RESUMES_PER_PASS = 3;

/** What the stopped run itself recorded. It never changes, so a restart reads the same again. */
interface Stop {
  readonly account: string;
  readonly modelSelection: ModelSelection;
}

/** Resumes usage-limited threads when their quota returns before the scheduled reset. */
export const start = Effect.fn("EarlyQuotaResume.start")(function* () {
  const projections = yield* ProjectionStore.ProjectionStoreV2;
  const threads = yield* ThreadManagement.ThreadManagementService;
  const settings = yield* ServerSettings.ServerSettingsService;
  const providers = yield* ProviderRegistry.ProviderRegistry;
  const background = yield* BackgroundPolicy.BackgroundPolicy;
  const scope = yield* Effect.scope;

  let changed = true;
  let lastPassMs = 0;
  const stops = new Map<RunId, Stop | null>();
  const evidence = new Map<RunId, EarlyQuota.StopEvidence>();
  const attempted = new Map<RunId, string>();
  const polls = new Map<string, EarlyQuota.QuotaPoll>();
  const markChanged = Effect.sync(() => {
    changed = true;
  });

  // A stop allows one early attempt. If that attempt hits a limit too, the stop allows none.
  const readStop = Effect.fnUntraced(function* ({ thread, runId }: EarlyQuota.WaitingThread) {
    const known = stops.get(runId);
    if (known !== undefined) return known;
    const { runs, turnItems } = yield* projections.getThreadRecords(
      thread.id,
      ["runs", "turnItems"],
      { runIds: [runId], turnItemTypes: ["error"], turnItemRunId: runId },
    );
    const run = runs.find(({ id }) => id === runId);
    const account = latestRootProviderFailure(run ?? null, turnItems)?.quotaAccount;
    const stop =
      run && account && !EarlyQuota.isEarlyAttempt(run)
        ? { account, modelSelection: run.modelSelection }
        : null;
    stops.set(runId, stop);
    return stop;
  });

  const pass = Effect.fn("EarlyQuotaResume.pass", { attributes: routineSpan })(function* () {
    const now = yield* DateTime.now;
    const nowMs = DateTime.toEpochMillis(now);
    if (!changed && nowMs - lastPassMs < PASS_INTERVAL_MS) return;
    changed = false;
    lastPassMs = nowMs;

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
    // A thread the user snoozed can wait again later, so it keeps what was seen of its limit.
    const stoppedRuns = new Set(candidates.map(({ latestRunId }) => latestRunId));
    for (const seen of [stops, evidence, attempted]) {
      for (const runId of seen.keys()) if (!stoppedRuns.has(runId)) seen.delete(runId);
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
        needsEarlyRead: boolean;
        readonly needsCurrentRead: boolean;
      }
    >();
    let resumed = 0;
    const check = Effect.fnUntraced(function* (entry: EarlyQuota.WaitingThread) {
      const command = EarlyQuota.earlyResumeCommand(entry);
      if (attempted.get(entry.runId) === command.commandId) return;
      const stop = yield* readStop(entry);
      if (stop === null) return;
      // The next turn would spend another model's quota, which this stop says nothing about.
      const { modelSelection } = yield* projections.getThread(entry.thread.id);
      if (!modelSelectionsEqual(modelSelection, stop.modelSelection)) return;
      const findProvider = (all: ReadonlyArray<ServerProvider>) =>
        all.find(({ instanceId }) => instanceId === entry.thread.providerInstanceId);
      const provider = findProvider(snapshots);
      if (!provider || !EarlyQuota.readsOwnQuota(provider)) return;
      // Undefined until a reading names the account, so only a different one ends the wait here.
      const signedIn = EarlyQuota.quotaAccount(provider);
      if (signedIn !== undefined && signedIn !== stop.account) return;

      const reading = EarlyQuota.latestQuotaReading(provider, snapshots, stop.account);
      const settled =
        reading !== null && reading.atMs >= entry.stoppedMs + EarlyQuota.READING_GRACE_MS;
      const stopped =
        evidence.get(entry.runId) ??
        EarlyQuota.findStopEvidence(entry, provider, stop.account, reading, nowMs);
      if (stopped) evidence.set(entry.runId, stopped);
      // The account no longer shows the limit, so nothing can prove that this one reset.
      else if (settled) return;
      const room =
        signedIn !== undefined &&
        stopped !== null &&
        reading !== null &&
        EarlyQuota.quotaReturned(entry, provider, stopped, reading, nowMs);
      const ownReading = EarlyQuota.latestQuotaReading(provider, [provider], stop.account);
      const current =
        ownReading !== null && nowMs - ownReading.atMs <= EarlyQuota.CURRENT_READING_MS;
      if (room && settled && current) {
        if (resumed >= MAX_RESUMES_PER_PASS) {
          changed = true;
          return;
        }
        resumed += 1;
        attempted.set(entry.runId, command.commandId);
        // One command, so nothing changes unless the orchestrator still allows the resume.
        yield* threads.dispatch(command).pipe(
          Effect.provideService(EarlyQuota.AllowedEarlyResume, {
            commandId: command.commandId,
            accountUnchanged: Effect.map(providers.getProviders, (latest) => {
              const signedInNow = findProvider(latest);
              return (
                signedInNow !== undefined &&
                EarlyQuota.readsOwnQuota(signedInNow) &&
                EarlyQuota.quotaAccount(signedInNow) === stop.account
              );
            }),
          }),
        );
        return;
      }
      // Any instance can show that quota returned. Only this one can show who it is signed in to.
      const needsCurrentRead = room && settled;
      const key = needsCurrentRead ? `${stop.account}:${provider.instanceId}` : stop.account;
      const group = pending.get(key) ?? {
        provider,
        readingAtMs: (needsCurrentRead ? ownReading : reading)?.atMs ?? null,
        waiting: [],
        needsEarlyRead: false,
        needsCurrentRead,
      };
      group.waiting.push(entry);
      group.needsEarlyRead ||= room || stopped === null;
      pending.set(key, group);
    });
    for (const entry of waiting) {
      yield* check(entry).pipe(
        Effect.catchCause((cause) =>
          Effect.logWarning("orchestration-v2.early-quota-resume.failed", {
            threadId: entry.thread.id,
            cause,
          }),
        ),
      );
    }

    if (pending.size === 0) return;
    const { hostPower } = yield* background.snapshot;
    if (
      !EarlyQuota.hostAllowsQuotaPolls(
        hostPower,
        resolveServerBackgroundActivitySettings(yield* settings.getSettings),
      )
    )
      return;
    for (const [key, group] of pending) {
      const next = EarlyQuota.nextQuotaPoll({
        driver: group.provider.driver,
        waiting: group.waiting,
        readingAtMs: group.readingAtMs,
        needsEarlyRead: group.needsEarlyRead,
        needsCurrentRead: group.needsCurrentRead,
        poll: polls.get(key),
        nowMs,
      });
      if (next === null || next.dueMs > nowMs) continue;
      polls.set(key, { atMs: nowMs, failures: next.failures });
      yield* providers
        .refreshUsageLimits(group.provider.instanceId, { fresh: true })
        .pipe(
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
