import { CommandId, MessageId, type RunId, type ThreadId } from "@t3tools/contracts/baseSchemas";
import {
  IDLE_COMPACTION_TEXT,
  type OrchestrationV2Command,
} from "@t3tools/contracts/orchestrationV2";
import type { ServerSettings as Settings } from "@t3tools/contracts/settings";
import {
  cacheWarmingEnabled,
  MACHINE_IDLE_COMPACTION_MESSAGE_PREFIX,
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
import * as Duration from "effect/Duration";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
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
  const window = idleCompactionWindow(projection, nowMs, settings.machineIdlePolicy);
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

/** A settings change can make the same idle window eligible again. */
export function retryableCachePolicyRejection(cause: {
  readonly _tag: string;
  readonly cause?: unknown;
}) {
  return cause._tag === "OrchestratorDispatchError" && isThreadCachePolicyChanged(cause.cause);
}

export const checkBackgroundCachePolicy = Effect.fn("ThreadCachePolicyDispatch.check")(function* (
  command: MessageDispatch,
  projection: IdleCompactionRecords,
) {
  if (!isBackgroundCacheCommand(command)) return;
  const settings = yield* ServerSettings.ServerSettingsService;
  const current = yield* settings.getSettings;
  if (
    !backgroundCacheCommandAllowed(
      current,
      projection,
      command,
      DateTime.toEpochMillis(yield* DateTime.now),
    )
  ) {
    return yield* new ThreadCachePolicyChanged();
  }
});

export function makeIdleCompactionDispatch(
  orchestrator: Pick<OrchestratorV2Shape, "dispatch">,
  scheduledTasks: Pick<ScheduledTaskService["Service"], "list">,
) {
  let deferred: { readonly runId: RunId; readonly endMs: number } | undefined;
  const retryBefore = Effect.fnUntraced(function* (endMs: number) {
    const retryMs = Math.min(30_000, endMs - DateTime.toEpochMillis(yield* DateTime.now));
    if (retryMs <= 0) return "done" as const;
    yield* Effect.sleep(Duration.millis(retryMs));
    return DateTime.toEpochMillis(yield* DateTime.now) < endMs ? "retry" : "done";
  });

  return Effect.fn("ThreadCachePolicyDispatch.compact")(function* ({
    threadId,
    runId,
    machinePolicy,
    endMs,
    cacheExpiryMs,
  }: {
    readonly threadId: ThreadId;
    readonly runId: RunId;
    readonly machinePolicy: boolean;
    readonly endMs: number;
    readonly cacheExpiryMs: number | undefined;
  }) {
    const deadline = Math.min(endMs, deferred?.runId === runId ? deferred.endMs : Infinity);
    if (DateTime.toEpochMillis(yield* DateTime.now) >= deadline) return "done" as const;
    if (
      cacheExpiryMs !== undefined &&
      scheduledRunCanReuseCache((yield* scheduledTasks.list()).tasks, threadId, cacheExpiryMs)
    ) {
      // A schedule can be paused or skip a slot without starting a new turn. Let the timer
      // reconsider, but never move its original deadline or spend a cold read after waiting.
      deferred = { runId, endMs: Math.min(deadline, cacheExpiryMs) };
      return yield* retryBefore(deferred.endMs);
    }
    if (DateTime.toEpochMillis(yield* DateTime.now) >= deadline) return "done" as const;
    const submission = yield* Effect.result(
      orchestrator.dispatch({
        type: "message.dispatch",
        commandId: CommandId.make(`server:idle-compact:${threadId}:${runId}`),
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
      }),
    );
    if (submission._tag === "Success") return "done" as const;
    if (!retryableCachePolicyRejection(submission.failure)) return yield* submission.failure;
    return yield* retryBefore(deadline);
  });
}
