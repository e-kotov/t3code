import type { OrchestrationV2LinkedSender, ThreadId } from "@t3tools/contracts";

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
