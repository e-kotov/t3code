import type { EnvironmentProject } from "@t3tools/client-runtime/state/shell";
import { managedRuntimeModeDenial } from "@t3tools/client-runtime/contract-labels";
import { deriveThreadTitleSeed } from "@t3tools/client-runtime/operations";
import {
  CommandId,
  DEFAULT_PROVIDER_INTERACTION_MODE,
  DEFAULT_SERVER_SETTINGS,
  EnvironmentId,
  MessageId,
  type ModelSelection,
  type OrchestrationMessageContext,
  ProjectId,
  type RuntimeMode,
  type ScopedThreadRef,
  type ServerConfig,
  ThreadId,
} from "@t3tools/contracts";
import { resolveProjectSettings } from "@t3tools/shared/projectSettings";
import { resolveNewThreadModelSelection } from "@t3tools/shared/usageLimits";
import { Atom } from "effect/reactivity";
import { msg } from "gt-i18n";

import { buildModelOptions, findModelOption } from "../features/modelPicker/modelOptions.ts";
import { armLiveActivityForLocalWork } from "../features/notifications/pushRegistration.ts";
import { m as mNow } from "../i18n/messages.ts";
import { randomUUID } from "../platform/native.ts";
import {
  type DraftAttachment,
  flushSharedDraftFiles,
  loadSharedDraftFiles,
  readDraftAttachments,
  restoreDraftAttachments,
  detachDraftAttachments,
} from "./composerAttachments.ts";
import {
  clearComposerDraft,
  flushComposerDrafts,
  readComposerDraft,
  restoreComposerDraft,
  waitForComposerDraftsLoaded,
} from "./composerDrafts.ts";
import { isScratchProject } from "@t3tools/client-runtime/state/projects";
import {
  forgetSharedNewChat,
  readSharedNewChat,
  rememberSharedNewChat,
} from "./forkSharedNewChat.ts";
import { readPreferences, savePreferences } from "./preferences.ts";
import { appAtomRegistry } from "./registry.ts";
import { serverEnvironment } from "./server.ts";
import { takeReviewComments } from "./reviewComments.ts";
import { enqueueNewChat } from "./threadOutbox.ts";
import { composerSettingsAtom, environmentProjects } from "./threads.ts";

/**
 * The new-thread draft, like apps/mobile's new-task flow: where it runs and on which branch. The
 * model and permissions sit in the composer settings of `threadId`, the id the thread is created
 * with, so the composer's model picker edits them as it does for a thread.
 */
export type NewChatDraft = {
  readonly threadId: ThreadId;
  readonly environmentId: EnvironmentId | null;
  readonly projectId: ProjectId | null;
  /** null follows the project's default (`defaultThreadEnvMode`). */
  readonly workspaceMode: "local" | "worktree" | null;
  /** The new worktree's base branch; null takes the checkout's current branch. */
  readonly baseBranch: string | null;
  /** null follows the project's `newWorktreesStartFromOrigin`. */
  readonly startFromOrigin: boolean | null;
  /** Tracked repositories the new worktree takes, by path; null leaves the choice to the server. */
  readonly repositories: ReadonlyArray<string> | null;
  /** A pull request the thread starts from, in its own worktree at the PR's head. */
  readonly pullRequestReference?: string;
  /** A referenced thread's existing checkout. */
  readonly referenceWorktree?:
    | { readonly path: string; readonly branch: string | null }
    | undefined;
};

const freshDraft = (previous?: NewChatDraft): NewChatDraft => ({
  threadId: ThreadId.make(randomUUID()),
  environmentId: previous?.environmentId ?? null,
  projectId: previous?.projectId ?? null,
  workspaceMode: null,
  baseBranch: null,
  startFromOrigin: null,
  repositories: null,
});

/** Points the draft at another project; its branch and repository picks belonged to the old one. */
export function selectNewChatProject(environmentId: EnvironmentId, projectId: ProjectId): void {
  if (appAtomRegistry.get(newChatDraftAtom) === null) beginNewChat();
  updateNewChat({ environmentId, projectId, baseBranch: null, repositories: null });
}

export const newChatDraftAtom = Atom.make<NewChatDraft | null>(null).pipe(
  Atom.keepAlive,
  Atom.withLabel("nitro:new-chat-draft"),
);

/** Opens a draft: reuses the last project when `useLastProjectForNewThreads` is enabled. */
export function beginNewChat(options?: { readonly restoreShared?: boolean }): void {
  const savedShare = options?.restoreShared === true ? readSharedNewChat() : null;
  if (savedShare !== null) {
    restoreSharedNewChat(savedShare, savedShare.projectId);
    return;
  }
  const preferences = readPreferences();
  if (!preferences.useLastProjectForNewThreads) {
    appAtomRegistry.set(newChatDraftAtom, freshDraft());
    return;
  }
  const previous = appAtomRegistry.get(newChatDraftAtom);
  const remembered = preferences.lastThreadProject;
  const seed =
    remembered !== null
      ? {
          environmentId: EnvironmentId.make(remembered.environmentId),
          projectId: ProjectId.make(remembered.projectId),
        }
      : previous !== null
        ? { environmentId: previous.environmentId, projectId: previous.projectId }
        : undefined;
  appAtomRegistry.set(newChatDraftAtom, {
    ...freshDraft(),
    ...(seed === undefined ? {} : seed),
  });
}

export function restoreSharedNewChat(ref: ScopedThreadRef, projectId: ProjectId | null): void {
  const draft = appAtomRegistry.get(newChatDraftAtom);
  if (draft?.threadId === ref.threadId && draft.environmentId === ref.environmentId) {
    if (draft.projectId !== projectId)
      updateNewChat({ projectId, baseBranch: null, repositories: null });
    return;
  }
  appAtomRegistry.set(newChatDraftAtom, { ...freshDraft(), ...ref, projectId });
}

/** Opens a draft on the pull request's project, to run in the PR's worktree. */
export function beginNewChatFromPullRequest(input: {
  readonly environmentId: EnvironmentId;
  readonly projectId: ProjectId;
  readonly pullRequestReference: string;
}): NewChatDraft {
  const draft: NewChatDraft = {
    ...freshDraft(),
    environmentId: input.environmentId,
    projectId: input.projectId,
    workspaceMode: "worktree",
    pullRequestReference: input.pullRequestReference,
  };
  appAtomRegistry.set(newChatDraftAtom, draft);
  return draft;
}

export function updateNewChat(patch: Partial<Omit<NewChatDraft, "threadId">>): void {
  const current = appAtomRegistry.get(newChatDraftAtom);
  if (current === null) return;
  const { pullRequestReference, referenceWorktree, ...rest } = current;
  // A pull request belongs to the project it was opened on.
  const sameProject =
    (patch.environmentId === undefined || patch.environmentId === current.environmentId) &&
    (patch.projectId === undefined || patch.projectId === current.projectId);
  appAtomRegistry.set(newChatDraftAtom, {
    ...rest,
    ...(sameProject && pullRequestReference !== undefined ? { pullRequestReference } : {}),
    ...(sameProject && patch.workspaceMode === undefined && referenceWorktree !== undefined
      ? { referenceWorktree }
      : {}),
    ...patch,
  });
}

let reassigningSharedDraft = false;

/** Move a shared draft to the selected server before changing the composer's key. */
export async function selectNewChatDestination(
  patch: Partial<Omit<NewChatDraft, "threadId">> & {
    readonly environmentId: EnvironmentId;
    readonly projectId: ProjectId | null;
  },
): Promise<boolean> {
  const draft = appAtomRegistry.get(newChatDraftAtom);
  const saved =
    draft?.environmentId != null
      ? readSharedNewChat({ environmentId: draft.environmentId, threadId: draft.threadId })
      : null;
  if (draft === null || saved === null) {
    updateNewChat(patch);
    return true;
  }
  if (reassigningSharedDraft) return false;
  const ownsDraft = () => appAtomRegistry.get(newChatDraftAtom) === draft;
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
    const sourceUnchanged = () =>
      ownsDraft() &&
      readComposerDraft(sourceKey) === source &&
      readDraftAttachments(sourceKey) === files;
    restoreComposerDraft(nextKey, source.text, source.records);
    restoreDraftAttachments(nextKey, next.environmentId, files);
    await Promise.all([flushComposerDrafts(), flushSharedDraftFiles()]);
    if (!sourceUnchanged()) return false;
    await rememberSharedNewChat(next, patch.projectId);
    if (!sourceUnchanged()) {
      await rememberSharedNewChat(saved, saved.projectId);
      return false;
    }
    updateNewChat(patch);
    clearComposerDraft(sourceKey);
    detachDraftAttachments(sourceKey, saved.environmentId, files);
    return true;
  } finally {
    reassigningSharedDraft = false;
  }
}

export function projectSettingsOf(config: ServerConfig | null, project: EnvironmentProject | null) {
  return resolveProjectSettings(
    config?.settings ?? DEFAULT_SERVER_SETTINGS,
    project?.id ?? null,
    project,
  ).settings;
}

/**
 * The model a new thread starts on when the composer has no pick, as apps/mobile resolves it:
 * the project's default, else the provider default, swapped for the fallback while its limit is
 * spent. The t3.json project file's overrides are not read.
 */
export function defaultNewThreadModel(
  config: ServerConfig | null,
  project: EnvironmentProject | null,
): ModelSelection | null {
  const settings = projectSettingsOf(config, project);
  const options = buildModelOptions(config, null, project?.id ?? null);
  const projectDefault = settings.defaultModelSelection ?? null;
  const usableDefault =
    projectDefault !== null && findModelOption(config, options, projectDefault) !== null
      ? projectDefault
      : null;
  const defaultSelection =
    usableDefault ??
    options.find((option) => option.isDefault)?.selection ??
    options[0]?.selection ??
    null;
  return resolveNewThreadModelSelection({
    defaultSelection,
    fallbackSelection: config?.settings.fallbackModelSelection ?? null,
    providers: config?.providers ?? [],
    now: Date.now(),
    ...(config ? { settings: config.settings } : {}),
    projectId: project?.id ?? null,
  }).selection;
}

export function defaultNewThreadRuntimeMode(
  config: ServerConfig | null,
  project: EnvironmentProject | null,
): RuntimeMode {
  return projectSettingsOf(config, project).defaultRuntimeMode;
}

export function defaultWorkspaceMode(
  config: ServerConfig | null,
  project: EnvironmentProject | null,
): "local" | "worktree" {
  return projectSettingsOf(config, project).defaultThreadEnvMode === "worktree"
    ? "worktree"
    : "local";
}

/**
 * Saves the thread with its first message to the outbox, which creates it as apps/mobile's outbox
 * delivers a new task. Resolves once it is saved: why it could not be, else whether it waits for
 * its environment (`queued`) rather than starting now.
 */
export async function startNewChat(input: {
  readonly draft: NewChatDraft;
  readonly text: string;
  readonly attachments: ReadonlyArray<DraftAttachment>;
  /** The records the text's mention chips name. */
  readonly mentions?: OrchestrationMessageContext | undefined;
  readonly currentBranch: string | null;
  /** null while the project's refs are unread, as when its environment is offline. */
  readonly isGitRepo: boolean | null;
  /** A non-Git project folder whose tracked Git repositories can still get a worktree. */
  readonly tracksGitRepositories: boolean;
}): Promise<{ readonly failure: string } | { readonly failure: null; readonly queued: boolean }> {
  const { draft, text } = input;
  if (draft.environmentId === null || draft.projectId === null) {
    return { failure: mNow(msg("Choose a project first.")) };
  }
  const environmentId = draft.environmentId;
  const project = appAtomRegistry.get(
    environmentProjects.projectAtom({ environmentId, projectId: draft.projectId }),
  );
  if (project === null) return { failure: mNow(msg("This project is not loaded yet.")) };
  const config = appAtomRegistry.get(serverEnvironment.configValueAtom(environmentId));
  const settings = appAtomRegistry.get(
    composerSettingsAtom({ environmentId, threadId: draft.threadId }),
  );
  const modelSelection = settings.modelSelection ?? defaultNewThreadModel(config, project);
  if (modelSelection === null) {
    return { failure: mNow(msg("No model is available on this environment.")) };
  }
  const runtimeMode =
    settings.runtimeMode !== undefined &&
    managedRuntimeModeDenial(config?.managedPolicy, settings.runtimeMode) === undefined
      ? settings.runtimeMode
      : defaultNewThreadRuntimeMode(config, project);
  const canWorktree = input.isGitRepo !== false || input.tracksGitRepositories;
  const reference = draft.referenceWorktree;
  const workspaceMode =
    canWorktree && reference === undefined
      ? (draft.workspaceMode ?? defaultWorkspaceMode(config, project))
      : "local";
  const branch =
    reference !== undefined
      ? reference.branch
      : workspaceMode === "worktree"
        ? (draft.baseBranch ?? input.currentBranch)
        : input.currentBranch;
  const startFromOrigin =
    input.isGitRepo !== false &&
    (draft.startFromOrigin ?? projectSettingsOf(config, project).newWorktreesStartFromOrigin);
  // Context chips added to the draft, such as the pull request it starts from.
  const chips = takeReviewComments({ environmentId, threadId: draft.threadId }, text);
  const records = [...(input.mentions?.records ?? []), ...(chips.context?.records ?? [])];
  const title = deriveThreadTitleSeed(
    {
      text,
      attachments: input.attachments.map((attachment) => ({
        type: attachment.kind === "image" ? "image" : "file",
        name: attachment.name,
      })),
    },
    mNow,
  );
  const outcome = await enqueueNewChat({
    environmentId,
    threadId: draft.threadId,
    messageId: MessageId.make(randomUUID()),
    commandId: CommandId.make(randomUUID()),
    text: chips.text,
    ...(records.length > 0 ? { context: { version: 1 as const, records } } : {}),
    ...(workspaceMode === "worktree" && draft.pullRequestReference
      ? { pullRequestReference: draft.pullRequestReference }
      : {}),
    attachments: input.attachments,
    title,
    modelSelection,
    runtimeMode,
    interactionMode: DEFAULT_PROVIDER_INTERACTION_MODE,
    projectId: project.id,
    projectTitle: project.title,
    projectCwd: project.workspaceRoot,
    ...(reference === undefined ? {} : { worktreePath: reference.path }),
    workspaceMode,
    branch,
    startFromOrigin,
    ...(workspaceMode === "worktree" && draft.repositories !== null
      ? { repositories: draft.repositories }
      : {}),
    createdAt: new Date().toISOString(),
  });
  await forgetSharedNewChat({ environmentId, threadId: draft.threadId }).catch(() => undefined);
  armLiveActivityForLocalWork({
    environmentId,
    threadTitle: title,
    projectTitle: project.title,
  });
  if (!isScratchProject(project, config?.scratchWorkspaceRoot)) {
    const last = readPreferences().lastThreadProject;
    if (last?.environmentId !== environmentId || last?.projectId !== project.id) {
      void savePreferences({ lastThreadProject: { environmentId, projectId: project.id } });
    }
  }
  return { failure: null, queued: outcome.queued };
}

/** Starts the next draft once the sent one has left the screen, so it never shows blank. */
export function resetNewChat(sent: NewChatDraft): void {
  // A draft opened since is the user's next thread; only the one sent is replaced.
  if (appAtomRegistry.get(newChatDraftAtom)?.threadId !== sent.threadId) return;
  appAtomRegistry.set(
    newChatDraftAtom,
    readPreferences().useLastProjectForNewThreads ? freshDraft(sent) : freshDraft(),
  );
}
