import { CommandId, MessageId, type RunId, type ThreadId } from "@t3tools/contracts/baseSchemas";
import {
  IDLE_COMPACTION_TEXT,
  type OrchestrationV2Command,
  type OrchestrationV2DomainEvent,
} from "@t3tools/contracts/orchestrationV2";
import type { ServerSettingsError, ServerSettings as Settings } from "@t3tools/contracts/settings";
import {
  cacheWarmingEnabled,
  MACHINE_IDLE_COMPACTION_MESSAGE_PREFIX,
  type MachineIdlePolicy,
  isIdleThreadProvider,
  isNeonCacheModel,
  resolveThreadIdleCompaction,
} from "@t3tools/shared/threadCachePolicy";
import { deriveCacheHud } from "@t3tools/shared/cacheHud";
import { modelSelectionsEqual } from "@t3tools/shared/model";
import { latestExecutedRun } from "@t3tools/shared/orchestrationV2ThreadError";
import { hasWarmCacheEvidence, isUserIdleTurn, machineWarmWindow } from "./IdleThreadTiming.ts";
import { isActiveRun } from "./CommandPolicy.ts";
import { idleCompactionWindow, type IdleCompactionRecords } from "./IdleCompaction.ts";

import type { OrchestratorV2Shape } from "./Orchestrator.ts";
import * as Context from "effect/Context";
import * as Duration from "effect/Duration";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as FiberMap from "effect/FiberMap";
import * as Schema from "effect/Schema";
import * as ServerSettings from "../serverSettings.ts";
import type { ScheduledTaskService } from "../scheduledTasks/ScheduledTaskService.ts";
import { scheduledRunCanReuseCache } from "./IdleCompactionSchedule.ts";

type MessageDispatch = Extract<OrchestrationV2Command, { readonly type: "message.dispatch" }>;

export function isBackgroundCacheCommand(command: MessageDispatch) {
  return (
    command.creationSource === "server" &&
    (command.commandId.startsWith("command:cache-warm:") ||
      command.commandId.startsWith("server:idle-compact:"))
  );
}

export function backgroundCacheCommandAllowed(
  settings: Settings,
  projection: IdleCompactionRecords,
  command: MessageDispatch,
  nowMs: number,
  compactionWindow?: ReturnType<typeof idleCompactionWindow>,
) {
  if (command.commandId.startsWith("command:cache-warm:")) {
    if (!cacheWarmingEnabled(settings, command.threadId)) return false;
    const policy = settings.machineIdlePolicy;
    const machineCommand = command.commandId.startsWith("command:cache-warm:machine:");
    if (policy === undefined) return !machineCommand;
    const latest = latestExecutedRun(projection.runs);
    const provider = projection.providerThreads.find(
      (entry) => entry.id === projection.thread.activeProviderThreadId,
    );
    const driver: string | undefined = provider?.driver;
    if (
      !machineCommand ||
      latest?.status !== "completed" ||
      latest.completedAt === null ||
      provider === undefined ||
      driver === undefined ||
      !isIdleThreadProvider(driver) ||
      projection.thread.settledAt !== null ||
      !modelSelectionsEqual(latest.modelSelection, projection.thread.modelSelection) ||
      latest.providerThreadId !== provider.id ||
      provider.providerInstanceId !== projection.thread.providerInstanceId ||
      (driver === "antigravity" && !isNeonCacheModel(projection.thread.modelSelection.model)) ||
      !projection.messages.some(
        (message) => message.id === latest.userMessageId && isUserIdleTurn(message),
      ) ||
      settings.cacheWarmingLastWindows[command.threadId] === latest.id ||
      !command.commandId.startsWith(`command:cache-warm:machine:${command.threadId}:${latest.id}:`)
    )
      return false;
    const hud = deriveCacheHud(
      provider.driver,
      projection.providerTurns.flatMap((turn) =>
        turn.providerThreadId === provider.id && turn.tokenUsage !== undefined
          ? [turn.tokenUsage]
          : [],
      ),
      projection.thread.modelSelection,
    );
    if (hud === null || !hasWarmCacheEvidence(hud)) return false;
    const window = machineWarmWindow(latest.completedAt, policy[driver].idleMinutes, hud);
    return window !== null && nowMs >= window.startMs && nowMs < window.endMs;
  }
  const window =
    compactionWindow === undefined
      ? idleCompactionWindow(projection, nowMs, settings.machineIdlePolicy)
      : compactionWindow;
  const mode = resolveThreadIdleCompaction(
    settings,
    command.threadId,
    projection.thread.providerInstanceId,
  );
  // Without a machine policy, the service compacts right after a scheduled run whose next run would
  // miss the cache, whatever the mode is unless it is off.
  const run = projection.runs.find((entry) => entry.id === window?.runId);
  const afterScheduledRun =
    settings.machineIdlePolicy === undefined &&
    projection.messages.some(
      (message) => message.id === run?.userMessageId && message.scheduledTaskId !== undefined,
    );
  return (
    window !== null &&
    (afterScheduledRun
      ? mode !== "off"
      : mode === "beforeCacheExpires" && nowMs >= window.startMs) &&
    !projection.runs.some((run) => run.status === "queued" || isActiveRun(run)) &&
    command.commandId === `server:idle-compact:${command.threadId}:${window.runId}`
  );
}

class ThreadCachePolicyChanged extends Schema.TaggedError<ThreadCachePolicyChanged>()(
  "ThreadCachePolicyChanged",
  {},
) {}

const isThreadCachePolicyChanged = Schema.is(ThreadCachePolicyChanged);

/** Preserve the command ID when the same idle window could become eligible again. */
export function retryableCachePolicyRejection(cause: {
  readonly _tag: string;
  readonly cause?: unknown;
}) {
  return cause._tag === "OrchestratorDispatchError" && isThreadCachePolicyChanged(cause.cause);
}

type CompactionWindow = NonNullable<ReturnType<typeof idleCompactionWindow>>;
type ReadCompactionWindow = Effect.Effect<CompactionWindow | null, ServerSettingsError>;

// A server-only guard carried through the dispatch locks, not through the command schema.
const IdleCompactionAcceptance = Context.Reference<
  | {
      readonly commandId: CommandId;
      readonly check: (readWindow: ReadCompactionWindow) => Effect.Effect<boolean>;
    }
  | undefined
>("t3/orchestration-v2/IdleCompactionAcceptance", { defaultValue: () => undefined });

export const checkBackgroundCachePolicy = Effect.fn("ThreadCachePolicyDispatch.check")(function* (
  command: MessageDispatch,
  projection: IdleCompactionRecords,
) {
  if (!isBackgroundCacheCommand(command)) return;
  const settings = yield* ServerSettings.ServerSettingsService;
  const acceptance = yield* IdleCompactionAcceptance;
  if (acceptance?.commandId === command.commandId) {
    const readWindow = Effect.gen(function* () {
      const nowMs = DateTime.toEpochMillis(yield* DateTime.now);
      const current = yield* settings.getSettings;
      const window = idleCompactionWindow(projection, nowMs, current.machineIdlePolicy);
      return backgroundCacheCommandAllowed(current, projection, command, nowMs, window)
        ? window
        : null;
    });
    if (yield* acceptance.check(readWindow)) return;
  } else {
    const current = yield* settings.getSettings;
    const nowMs = DateTime.toEpochMillis(yield* DateTime.now);
    if (backgroundCacheCommandAllowed(current, projection, command, nowMs)) return;
  }
  return yield* new ThreadCachePolicyChanged();
});

export function makeIdleCompactionDispatch(
  orchestrator: Pick<OrchestratorV2Shape, "dispatch">,
  scheduledTasks: Pick<ScheduledTaskService["Service"], "list">,
  startedAt: DateTime.Utc,
) {
  // Keep the bound even after it passes, until a newer run or deletion retires it.
  const deferred = new Map<
    ThreadId,
    { readonly runId: RunId; readonly ordinal: number; readonly endMs: number }
  >();
  const bound = (threadId: ThreadId, window: CompactionWindow) => {
    const prior = deferred.get(threadId);
    if (prior?.runId !== window.runId) return window.endMs;
    const endMs = Math.min(window.endMs, window.cacheExpiryMs, prior.endMs);
    if (endMs < prior.endMs) deferred.set(threadId, { ...prior, endMs });
    return endMs;
  };
  const window = (records: IdleCompactionRecords, nowMs: number, policy?: MachineIdlePolicy) => {
    // Record a narrowed deadline even if the new window is already over.
    const eligible = idleCompactionWindow(records, nowMs, policy, { includeExpired: true });
    if (eligible === null) return null;
    const completedAt = records.runs.find((run) => run.id === eligible.runId)?.completedAt;
    // An earlier server might have deferred this run. Without its bound, assume cache expiry.
    const recovered = completedAt != null && DateTime.isLessThan(completedAt, startedAt);
    const boundMs = bound(records.thread.id, eligible);
    const endMs = recovered ? Math.min(boundMs, eligible.cacheExpiryMs) : boundMs;
    return endMs > Math.max(nowMs, eligible.startMs) ? { ...eligible, endMs } : null;
  };
  const observe = (timers: FiberMap.FiberMap<ThreadId>) => (event: OrchestrationV2DomainEvent) => {
    if (event.type === "thread.deleted") {
      deferred.delete(event.threadId);
      return FiberMap.remove(timers, event.threadId);
    }
    if (event.type !== "run.created" && event.type !== "run.updated") return Effect.void;
    const prior = deferred.get(event.threadId);
    if (
      prior !== undefined &&
      event.payload.startedAt !== null &&
      event.payload.ordinal > prior.ordinal
    ) {
      deferred.delete(event.threadId);
    }
    return Effect.void;
  };
  const retryBefore = Effect.fnUntraced(function* (endMs: number) {
    const retryMs = Math.min(30_000, endMs - DateTime.toEpochMillis(yield* DateTime.now));
    if (retryMs <= 0) return "done" as const;
    yield* Effect.sleep(Duration.millis(retryMs));
    return DateTime.toEpochMillis(yield* DateTime.now) < endMs ? "retry" : "done";
  });

  const send = Effect.fn("ThreadCachePolicyDispatch.compact")(function* (
    threadId: ThreadId,
    machinePolicy: MachineIdlePolicy | undefined,
    window: CompactionWindow,
  ) {
    const { runId, ordinal } = window;
    const commandId = CommandId.make(`server:idle-compact:${threadId}:${runId}`);
    let deadline = bound(threadId, window);
    const defer = (current: CompactionWindow) => {
      deadline = Math.min(deadline, bound(threadId, current), current.cacheExpiryMs);
      deferred.set(threadId, { runId, ordinal, endMs: deadline });
      return false;
    };
    const canSubmit = Effect.fnUntraced(function* (readWindow: ReadCompactionWindow) {
      const initial = yield* Effect.result(readWindow);
      if (initial._tag === "Failure") return defer(window);
      const before = initial.success;
      if (before === null) return false;
      deadline = Math.min(deadline, bound(threadId, before));
      if (DateTime.toEpochMillis(yield* DateTime.now) >= deadline) return false;
      const listed = yield* Effect.result(scheduledTasks.list());
      if (listed._tag === "Failure") return defer(before);
      const { tasks } = listed.success;
      // Preserve a discovered deferral even if settings cannot be read again.
      const continuing = scheduledRunCanReuseCache(tasks, threadId, before.cacheExpiryMs);
      if (continuing) defer(before);
      const refreshed = yield* Effect.result(readWindow);
      if (refreshed._tag === "Failure") return defer(before);
      const latest = refreshed.success;
      if (latest === null) return false;
      deadline = Math.min(deadline, bound(threadId, latest));
      if (scheduledRunCanReuseCache(tasks, threadId, latest.cacheExpiryMs)) return defer(latest);
      return !continuing && DateTime.toEpochMillis(yield* DateTime.now) < deadline;
    });
    if (!(yield* canSubmit(Effect.succeed(window)))) return yield* retryBefore(deadline);
    const submission = yield* Effect.result(
      orchestrator
        .dispatch({
          type: "message.dispatch",
          commandId,
          messageId: MessageId.make(
            `${machinePolicy ? MACHINE_IDLE_COMPACTION_MESSAGE_PREFIX : "idle-compact:"}${threadId}:${runId}`,
          ),
          threadId,
          text: IDLE_COMPACTION_TEXT,
          attachments: [],
          createdBy: "agent",
          creationSource: "server",
          idleCompaction: "beforeCacheExpires",
          dispatchMode: { type: "start_immediately" },
        })
        .pipe(Effect.provideService(IdleCompactionAcceptance, { commandId, check: canSubmit })),
    );
    if (submission._tag === "Success") return "done" as const;
    if (!retryableCachePolicyRejection(submission.failure)) return yield* submission.failure;
    return yield* retryBefore(deadline);
  });
  return { window, send, observe };
}
