import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { OrchestrationV2LinkedSender } from "@t3tools/contracts/orchestrationV2";

/**
 * Names the thread that launched a thread on its first message. A linked environment's agent has
 * no thread here, so the link's sender header names it instead; without it the launched thread
 * cannot point back at the thread that started it.
 */
export function launchSenderFields(
  callerThreadId: ThreadId | undefined,
  linkedSender: OrchestrationV2LinkedSender | undefined,
): { readonly senderThreadId?: ThreadId; readonly linkedSender?: OrchestrationV2LinkedSender } {
  if (callerThreadId !== undefined) return { senderThreadId: callerThreadId };
  return linkedSender === undefined ? {} : { linkedSender };
}

/**
 * The thread an agent launched a thread from, kept on the new thread itself. Its first message
 * cannot carry this: a launch may have no prompt, and then someone else may send the first one.
 */
export function launchedByField(
  environmentId: EnvironmentId,
  caller: { readonly id: ThreadId; readonly title: string } | undefined,
  linkedSender: OrchestrationV2LinkedSender | undefined,
): { readonly launchedBy?: OrchestrationV2LinkedSender } {
  if (caller !== undefined) {
    return { launchedBy: { environmentId, threadId: caller.id, title: caller.title } };
  }
  return linkedSender === undefined ? {} : { launchedBy: linkedSender };
}
