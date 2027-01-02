import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { NewChatDraft } from "../../state/newChat.ts";

/** A draft's workspace belongs to its exact environment and thread, never the ID alone. */
export function forkDraftWorkspaceProject(
  draft: Pick<NewChatDraft, "environmentId" | "threadId" | "projectId"> | null,
  threadRef: ScopedThreadRef,
) {
  return draft?.threadId === threadRef.threadId && draft.environmentId === threadRef.environmentId
    ? draft.projectId
    : null;
}
