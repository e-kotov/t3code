import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import {
  formatComposerContextReference,
  threadContextRecord,
} from "@t3tools/shared/composerContextReferences";

import type { NewChatDraft } from "../../state/newChat.ts";

export const NEW_THREAD_WITH_REFERENCE_ACTION = "new-thread-with-reference";

type ReferencedThread = Pick<
  EnvironmentThreadShell,
  "environmentId" | "id" | "projectId" | "title" | "branch" | "worktreePath"
>;

/**
 * apps/mobile's "New thread with reference": a new-thread draft where the source thread worked
 * (its branch, or its local checkout), holding a chip that attaches the source thread as context.
 * A scratch project's worktree is the thread's own, so the new thread takes the project's default.
 */
export function newThreadReferenceDraft(thread: ReferencedThread, scratch: boolean) {
  const record = threadContextRecord(
    { environmentId: thread.environmentId, threadId: thread.id },
    thread.title,
  );
  const workspace: Pick<NewChatDraft, "workspaceMode" | "baseBranch"> =
    scratch || (thread.branch === null && thread.worktreePath !== null)
      ? { workspaceMode: null, baseBranch: null }
      : thread.branch === null
        ? { workspaceMode: "local", baseBranch: null }
        : {
            workspaceMode: thread.worktreePath === null ? "local" : "worktree",
            baseBranch: thread.branch,
          };
  return {
    patch: {
      environmentId: thread.environmentId,
      projectId: thread.projectId,
      repositories: null,
      ...workspace,
    },
    record,
    text: `${formatComposerContextReference(record)} `,
  };
}
