import type { MessageId, RunId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { type ScheduledTask, scheduledTaskThreadMode } from "@t3tools/contracts/scheduledTask";
import { resolveProjectProviderInstanceEnabled } from "@t3tools/contracts/settings";
import * as DateTime from "effect/DateTime";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as FiberMap from "effect/FiberMap";
import * as Option from "effect/Option";
import * as Stream from "effect/Stream";

import * as ScheduledTaskService from "../scheduledTasks/ScheduledTaskService.ts";
import { forkParked } from "../serverActivation.ts";
import * as ServerSettings from "../serverSettings.ts";
import { BackgroundCompactions } from "./BackgroundCompactionService.ts";
import { idleCompactionWindow } from "./IdleCompaction.ts";
import * as Orchestrator from "./Orchestrator.ts";
import * as ProjectionStore from "./ProjectionStore.ts";
import * as ProviderSessionManager from "./ProviderSessionManager.ts";
import { resolveThreadIdleCompaction } from "@t3tools/shared/threadCachePolicy";
import { watchThreadCachePolicies } from "./ThreadCachePolicyService.ts";
import { makeIdleCompactionDispatch } from "./ThreadCachePolicyDispatch.ts";

function continuesThread(task: ScheduledTask, threadId: ThreadId): boolean {
  return task.enabled && task.threadId === threadId && scheduledTaskThreadMode(task) === "continue";
}

/** When this task next continues the thread's conversation, or null. */
function nextRunInThreadMs(task: ScheduledTask, threadId: ThreadId): number | null {
  if (!continuesThread(task, threadId) || task.nextRunAt === null) return null;
  const nextRunMs = Date.parse(task.nextRunAt);
  return Number.isFinite(nextRunMs) ? nextRunMs : null;
}

// Keep the fork's explicit machine policy separate from the provider's scheduled Claude policy.
export const make = Effect.gen(function* () {
  const orchestrator = yield* Orchestrator.OrchestratorV2;
  const projections = yield* ProjectionStore.ProjectionStoreV2;
  const settings = yield* ServerSettings.ServerSettingsService;
  const scheduledTasks = yield* ScheduledTaskService.ScheduledTaskService;
  const backgroundCompactions = yield* BackgroundCompactions;
  const providerSessions = yield* ProviderSessionManager.ProviderSessionManagerV2;

  /** When the task behind this message next continues the thread, or null to not compact for it. */
  const scheduledContinuation = Effect.fn("IdleCompactionService.scheduledContinuation")(function* (
    threadId: ThreadId,
    userMessageId: MessageId,
  ) {
    const message = (yield* projections.getMessagesById(threadId, [userMessageId])).get(
      userMessageId,
    );
    if (message?.scheduledTaskId === undefined) return null;
    const task = yield* scheduledTasks.findSettled(message.scheduledTaskId);
    // A one-time task can already be gone when its turn completes.
    if (task === null) return { nextRunMs: null };
    if (!continuesThread(task, threadId)) return null;
    const nextRunMs = nextRunInThreadMs(task, threadId);
    // Only a one-time task is finished without a next run; a webhook can fire again at any time.
    return nextRunMs === null && task.schedule.type !== "once" ? null : { nextRunMs };
  });

  const compactWhenDue = Effect.fn("IdleCompactionService.compactWhenDue")(
    function* (
      threadId: ThreadId,
      completedRun: {
        readonly id: RunId;
        readonly userMessageId?: MessageId;
        readonly freshContext?: boolean | undefined;
      },
    ) {
      const dispatch = makeIdleCompactionDispatch(orchestrator, scheduledTasks);
      let run = completedRun;
      // Loops after the wait or a retarget: the thread may have moved on.
      while (true) {
        const current = yield* settings.getSettings;
        const thread = yield* projections.getThread(threadId);
        const claudeInstance = Object.hasOwn(current.providerInstances, thread.providerInstanceId)
          ? current.providerInstances[thread.providerInstanceId]?.driver === "claudeAgent"
          : thread.providerInstanceId === "claudeAgent";
        const mode = resolveThreadIdleCompaction(current, threadId, thread.providerInstanceId);
        if (
          (current.machineIdlePolicy === undefined && !claudeInstance) ||
          mode === "off" ||
          !resolveProjectProviderInstanceEnabled(
            current,
            thread.projectId,
            thread.providerInstanceId,
          )
        )
          return;
        const scheduled =
          current.machineIdlePolicy === undefined &&
          run.userMessageId !== undefined &&
          !run.freshContext
            ? yield* scheduledContinuation(threadId, run.userMessageId)
            : null;
        if (mode !== "beforeCacheExpires" && scheduled === null) return;
        const activeProviderThreadIds =
          thread.activeProviderThreadId === null ? [] : [thread.activeProviderThreadId];
        const records = yield* projections.getThreadRecords(
          threadId,
          [
            "runs",
            "messages",
            "providerThreads",
            "providerTurns",
            "runtimeRequests",
            "turnItems",
            "contextTransfers",
          ],
          {
            messageRunIds: [run.id],
            turnItemTypes: ["command_execution", "dynamic_tool", "subagent"],
            turnItemStatuses: ["pending", "running", "waiting"],
            // The latest run, active runs that hold background work, and rolled-back runs whose
            // items it ignores.
            runStatuses: ["preparing", "starting", "running", "rolled_back"],
            includeLatestRun: true,
            // Without an active provider thread there is no session to compact.
            providerThreadIds: activeProviderThreadIds,
            providerTurnThreadIds: activeProviderThreadIds,
            latestProviderTurnUsageOnly: true,
            runtimeRequestStatuses: ["pending"],
            contextTransferStatuses: ["pending"],
          },
        );
        const recordsMode = resolveThreadIdleCompaction(
          current,
          threadId,
          records.thread.providerInstanceId,
        );
        if (
          recordsMode === "off" ||
          (recordsMode !== "beforeCacheExpires" && scheduled === null) ||
          !resolveProjectProviderInstanceEnabled(
            current,
            records.thread.projectId,
            records.thread.providerInstanceId,
          )
        )
          return;
        const latestRun = records.runs
          .filter((run) => run.status !== "cancelled" || run.startedAt !== null)
          .reduce<(typeof records.runs)[number] | undefined>(
            (latest, run) => (latest === undefined || run.ordinal > latest.ordinal ? run : latest),
            undefined,
          );
        // A late update for an earlier run replaced the latest run's timer, so take it over.
        if (latestRun?.status === "completed" && latestRun.id !== run.id) {
          run = latestRun;
          continue;
        }
        const nowMs = DateTime.toEpochMillis(yield* DateTime.now);
        const window = idleCompactionWindow(records, nowMs, current.machineIdlePolicy);
        if (window?.runId !== run.id) return;
        // The next task would miss the cache, unless this run's own native background work is
        // still running. An unfinished checkpoint still owns the thread; retain the normal
        // before-expiry timer when that policy is enabled.
        let compactNow =
          scheduled !== null &&
          (scheduled.nextRunMs === null || scheduled.nextRunMs > window.endMs) &&
          !window.hasNativeBackgroundWork &&
          (Boolean(latestRun?.checkpointId) ||
            !(yield* orchestrator.hasUnsettledCheckpointCapture(threadId)));
        if (compactNow) {
          // Another task may still reuse the warm cache, or be the only one left to continue.
          const { tasks } = yield* scheduledTasks.list();
          const nextRuns = tasks.flatMap((task) => nextRunInThreadMs(task, threadId) ?? []);
          compactNow = nextRuns.length > 0 && nextRuns.every((runMs) => runMs > window.endMs);
        }
        if (!compactNow && recordsMode !== "beforeCacheExpires") return;
        if (!compactNow && nowMs < window.startMs) {
          yield* Effect.sleep(Duration.millis(window.startMs - nowMs));
          continue;
        }
        // Dispatch treats the run as busy until its turn-end capture commits, and that commit
        // reports the run again, with its checkpoint, before the capture effect settles.
        if (
          !latestRun?.checkpointId &&
          (yield* orchestrator.hasUnsettledCheckpointCapture(threadId))
        )
          return;
        // A copy still being prepared answers this /compact once ready; a second compaction now
        // would discard it. If it is dropped instead, the next pass sends a plain /compact.
        // Past the cache expiry the window closes, so a copy that never settles sends nothing.
        if (records.thread.activeProviderThreadId !== null) {
          const waited = yield* backgroundCompactions
            .settled(records.thread.activeProviderThreadId)
            .pipe(Effect.timeoutOption(Duration.millis(window.endMs - nowMs)));
          if (Option.isNone(waited) || waited.value) continue;
        }
        // An owed wake is about to start its own run; a /compact now would get ahead of it.
        if (window.hasNativeBackgroundWork) {
          const providerThread = records.providerThreads.find(
            (candidate) => candidate.id === records.thread.activeProviderThreadId,
          );
          const session =
            providerThread?.providerSessionId == null
              ? Option.none()
              : yield* providerSessions.get(providerThread.providerSessionId);
          if (
            providerThread !== undefined &&
            Option.isSome(session) &&
            session.value.owesBackgroundWake !== undefined &&
            (yield* session.value.owesBackgroundWake(providerThread))
          )
            return;
        }
        const submission = yield* dispatch({
          threadId,
          runId: run.id,
          machinePolicy: current.machineIdlePolicy !== undefined,
          endMs: window.endMs,
          cacheExpiryMs: compactNow ? undefined : window.cacheExpiryMs,
        });
        if (submission === "retry") continue;
        return;
      }
    },
    (effect, threadId) =>
      effect.pipe(
        Effect.catch((cause) => Effect.logWarning("idle compaction skipped", { threadId, cause })),
      ),
  );

  const start = Effect.fn("IdleCompactionService.start")(function* () {
    // Keyed by thread: a newer completed run replaces the waiting timer.
    const timers = yield* FiberMap.make<ThreadId>();
    yield* watchThreadCachePolicies(timers, (threadId, id) => compactWhenDue(threadId, { id }));
    yield* forkParked(
      Stream.runForEach(orchestrator.streamReactorEvents("lifecycle"), (event) =>
        event.type === "run.updated" && event.payload.status === "completed"
          ? FiberMap.run(timers, event.threadId, compactWhenDue(event.threadId, event.payload))
          : Effect.void,
      ),
    );
  });
  return { start };
});
