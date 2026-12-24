import type { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";

import {
  detachDraftAttachments,
  flushSharedDraftFiles,
  loadSharedDraftFiles,
  readDraftAttachments,
  restoreDraftAttachments,
  suspendDraftAttachmentUploads,
} from "./composerAttachments.ts";
import {
  clearComposerDraft,
  flushComposerDrafts,
  forgetNewChatTarget,
  readComposerDraft,
  restoreComposerDraft,
  setNewChatTarget,
  waitForComposerDraftsLoaded,
} from "./composerDrafts.ts";
import { isSharedDraftFile } from "./forkSharedDraftFiles.ts";
import {
  forgetSharedNewChat,
  readSharedNewChat,
  rememberSharedNewChat,
} from "./forkSharedNewChat.ts";
import type { NewChatDraft } from "./newChat.ts";

let reassigningSharedDraft = false;

/** Move a shared draft to the selected server before changing the composer's key. */
export async function moveSharedNewChatDestination(
  readDraft: () => NewChatDraft | null,
  updateNewChat: (patch: Partial<Omit<NewChatDraft, "threadId">>) => void,
  patch: Partial<Omit<NewChatDraft, "threadId">> & {
    readonly environmentId: EnvironmentId;
    readonly projectId: ProjectId | null;
  },
): Promise<boolean> {
  const draft = readDraft();
  const saved =
    draft?.environmentId != null
      ? readSharedNewChat({ environmentId: draft.environmentId, threadId: draft.threadId })
      : null;
  if (draft === null || saved === null) {
    updateNewChat(patch);
    return true;
  }
  if (reassigningSharedDraft) return false;
  const ownsDraft = () => readDraft() === draft;
  reassigningSharedDraft = true;
  try {
    const next = { environmentId: patch.environmentId, threadId: draft.threadId };
    if (saved.environmentId === next.environmentId) {
      await rememberSharedNewChat(next, patch.projectId);
      if (!ownsDraft()) {
        await rememberSharedNewChat(saved, saved.projectId);
        return false;
      }
      updateNewChat(patch);
      return true;
    }

    await Promise.all([waitForComposerDraftsLoaded(), loadSharedDraftFiles()]);
    if (!ownsDraft()) return false;
    const sourceKey = `${saved.environmentId}:${saved.threadId}`;
    const nextKey = `${next.environmentId}:${next.threadId}`;
    const source = readComposerDraft(sourceKey);
    const files = readDraftAttachments(sourceKey);
    if (patch.projectId === null && files.some((file) => !isSharedDraftFile(file))) return false;
    const sourceUnchanged = () =>
      ownsDraft() &&
      readComposerDraft(sourceKey) === source &&
      readDraftAttachments(sourceKey) === files;
    const destination = readComposerDraft(nextKey);
    if (
      destination.text ||
      destination.records.length > 0 ||
      destination.newChat ||
      readDraftAttachments(nextKey).length > 0
    )
      return false;
    const releaseUploads = suspendDraftAttachmentUploads(nextKey);
    let associated = false;
    let committed = false;
    let stagedDraft = destination;
    let stagedFiles = readDraftAttachments(nextKey);
    try {
      restoreComposerDraft(nextKey, source.text, source.records);
      // Only local-only shares are staged before the durable destination association.
      // An interrupted process must never leave ordinary files queued on another machine.
      restoreDraftAttachments(nextKey, next.environmentId, files.filter(isSharedDraftFile));
      stagedDraft = readComposerDraft(nextKey);
      stagedFiles = readDraftAttachments(nextKey);
      await Promise.all([flushComposerDrafts(true), flushSharedDraftFiles()]);
      if (!sourceUnchanged()) return false;
      await rememberSharedNewChat(next, patch.projectId);
      associated = true;
      if (!sourceUnchanged()) return false;
      // Now the user's explicit destination is committed, save all selected fields
      // before retiring the source. Keep in-process uploads suspended through this save.
      restoreDraftAttachments(nextKey, next.environmentId, files);
      if (patch.projectId !== null) {
        // The target checkout must match the one selectNewChatDestination applies;
        // never carry another machine's PR or referenced worktree implicitly.
        const {
          pullRequestReference: _pullRequest,
          referenceWorktree: _worktree,
          ...previous
        } = draft;
        setNewChatTarget(
          { ...previous, ...patch, ...next, projectId: patch.projectId },
          { attachments: files },
        );
      }
      stagedDraft = readComposerDraft(nextKey);
      stagedFiles = readDraftAttachments(nextKey);
      await Promise.all([flushComposerDrafts(true), flushSharedDraftFiles()]);
      if (!sourceUnchanged()) return false;
      updateNewChat(patch);
      forgetNewChatTarget(sourceKey);
      clearComposerDraft(sourceKey);
      detachDraftAttachments(sourceKey, saved.environmentId, files);
      committed = true;
      return true;
    } finally {
      if (!committed) {
        try {
          // A destination can receive another share while the move's durable writes
          // wait. Never erase edits or picks that appeared after our staged snapshot.
          if (readComposerDraft(nextKey) === stagedDraft) {
            forgetNewChatTarget(nextKey);
            clearComposerDraft(nextKey);
          }
          // Detach only entries staged by this move, never delete local cache files.
          const stagedIds = new Set(stagedFiles.map(({ id }) => id));
          const copied = files.filter(({ id }) => stagedIds.has(id));
          detachDraftAttachments(nextKey, next.environmentId, copied);
          // Cleanup is synchronous before any potentially failing disk operation.
          // Revoke the destination association and persist the cleaned copy.
          await Promise.all([
            associated ? rememberSharedNewChat(saved, saved.projectId) : Promise.resolve(),
            flushComposerDrafts(true),
            flushSharedDraftFiles(),
          ]);
        } finally {
          releaseUploads();
        }
      } else {
        releaseUploads();
      }
    }
  } finally {
    reassigningSharedDraft = false;
  }
}

/** Retire only known sent share files after the outbox or thread acknowledges creation. */
export async function retireRecoveredSharedDraft(
  ref: ScopedThreadRef,
  sent: ReadonlySet<string>,
): Promise<boolean> {
  const key = `${ref.environmentId}:${ref.threadId}`;
  try {
    await forgetSharedNewChat(ref);
    detachDraftAttachments(
      key,
      ref.environmentId,
      readDraftAttachments(key).filter((file) => isSharedDraftFile(file) && sent.has(file.id)),
    );
    await flushSharedDraftFiles();
    forgetNewChatTarget(key);
    return true;
  } catch {
    // Preserve cached new-chat metadata for an independent cleanup retry.
    return false;
  }
}
