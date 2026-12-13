import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { msg } from "gt-i18n";

import { m as mNow, type MessageResolver } from "../../i18n/messages.ts";
import { openNewChatWithDraft } from "../../navigation/rootNavigation.ts";
import { addComposerDraftRecord } from "../../state/composerDrafts.ts";
import { beginNewChat, newChatDraftAtom, updateNewChat } from "../../state/newChat.ts";
import { appAtomRegistry } from "../../state/registry.ts";
import { environmentProjects } from "../../state/threads.ts";
import { alert } from "../../ui/uikit.ts";
import { queueComposerDraft } from "../thread/Composer.tsx";
import {
  NEW_THREAD_WITH_REFERENCE_ACTION,
  newThreadReferenceDraft,
} from "./forkNewThreadReference.logic.ts";

/** The thread row menu's "New thread with reference" entry. */
export function newThreadReferenceMenu(
  thread: Pick<EnvironmentThreadShell, "branch">,
  m: MessageResolver,
) {
  return {
    id: NEW_THREAD_WITH_REFERENCE_ACTION,
    title:
      thread.branch === null
        ? m(msg("New thread with reference"))
        : m(msg`New thread on ${{ branch: thread.branch }} with reference`),
    image: "square.and.pencil",
  };
}

/** Opens a new-thread draft in the thread's project and branch with the thread attached. */
export function startNewThreadWithReference(thread: EnvironmentThreadShell): void {
  const project = appAtomRegistry.get(
    environmentProjects.projectAtom({
      environmentId: thread.environmentId,
      projectId: thread.projectId,
    }),
  );
  const seed = newThreadReferenceDraft(thread, project?.isScratch === true);
  beginNewChat();
  updateNewChat(seed.patch);
  const draft = appAtomRegistry.get(newChatDraftAtom);
  if (draft === null) return;
  const target = { environmentId: thread.environmentId, threadId: draft.threadId };
  const key = `${target.environmentId}:${target.threadId}`;
  const attached = addComposerDraftRecord(key, seed.record);
  openNewChatWithDraft();
  if (attached) {
    queueComposerDraft(target, seed.text);
  } else {
    alert(
      mNow(msg("Could not add thread reference")),
      mNow(msg("Remove some context from the draft and try again.")),
    );
  }
}
