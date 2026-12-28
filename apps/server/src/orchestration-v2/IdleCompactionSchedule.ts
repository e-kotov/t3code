import type { ThreadId } from "@t3tools/contracts/baseSchemas";
import { type ScheduledTask, scheduledTaskThreadMode } from "@t3tools/contracts/scheduledTask";

export function scheduledRunCanReuseCache(
  tasks: ReadonlyArray<ScheduledTask>,
  threadId: ThreadId,
  cacheExpiryMs: number,
) {
  // A due task can be in the process of sending; do not require its timestamp to be in the future.
  return tasks.some(
    (task) =>
      task.enabled &&
      task.threadId === threadId &&
      scheduledTaskThreadMode(task) === "continue" &&
      task.nextRunAt !== null &&
      Date.parse(task.nextRunAt) <= cacheExpiryMs,
  );
}
