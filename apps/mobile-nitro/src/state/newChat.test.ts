import { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts";
import { Atom } from "effect/reactivity";
import { beforeEach, expect, it, vi } from "vite-plus/test";

const { enqueueNewChat, deviceCache, beforeCacheWrite } = vi.hoisted(() => ({
  deviceCache: new Map<string, string>(),
  beforeCacheWrite: { current: undefined as ((path: string) => Promise<void>) | undefined },
  enqueueNewChat: vi.fn(async (_chat: { readonly pullRequestReference?: string }) => ({
    queued: true,
  })),
}));

vi.mock("../platform/native.ts", () => ({
  randomUUID: () => "thread",
  t3Platform: () => ({
    readCacheFileSync: (path: string) => deviceCache.get(path),
    readCacheFile: async (path: string) => deviceCache.get(path),
    writeCacheFile: async (path: string, value: string) => {
      await beforeCacheWrite.current?.(path);
      deviceCache.set(path, value);
    },
  }),
}));
vi.mock("../features/modelPicker/modelOptions.ts", () => ({}));
vi.mock("../features/notifications/pushRegistration.ts", () => ({
  armLiveActivityForLocalWork: () => {},
}));
vi.mock("../i18n/messages.ts", () => ({ m: String }));
vi.mock("./preferences.ts", () => ({
  readPreferences: () => ({ useLastProjectForNewThreads: false, lastThreadProject: null }),
  savePreferences: async () => {},
}));
vi.mock("./server.ts", () => ({ serverEnvironment: { configValueAtom: () => Atom.make(null) } }));
vi.mock("./reviewComments.ts", () => ({
  takeReviewComments: (_key: unknown, text: string) => ({ text, restore: () => {} }),
}));
vi.mock("./composerAttachments.ts", () => {
  const emptyAttachments: readonly never[] = [];
  return {
    flushSharedDraftFiles: async () => {},
    loadSharedDraftFiles: async () => {},
    readDraftAttachments: () => emptyAttachments,
    restoreDraftAttachments: () => {},
    detachDraftAttachments: () => {},
  };
});
vi.mock("./threadOutbox.ts", () => ({ enqueueNewChat }));
vi.mock("./threads.ts", () => ({
  composerSettingsAtom: () =>
    Atom.make({ modelSelection: { instanceId: "codex", model: "gpt-5" } }),
  environmentProjects: {
    projectAtom: () =>
      Atom.make({ id: "project", title: "Project", workspaceRoot: "/repo", scripts: [] }),
  },
}));

import {
  beginNewChat,
  beginNewChatFromPullRequest,
  newChatDraftAtom,
  selectNewChatDestination,
  startNewChat,
  updateNewChat,
} from "./newChat.ts";
import { appAtomRegistry } from "./registry.ts";
import { readComposerDraft, setComposerDraftText } from "./composerDrafts.ts";
import {
  chooseNewChatDraft,
  readSharedNewChat,
  readSharedNewChats,
  rememberSharedNewChat,
} from "./forkSharedNewChat.ts";

const pullRequestReference = "https://github.com/acme/repo/pull/123";

beforeEach(() => {
  enqueueNewChat.mockClear();
  deviceCache.clear();
  beforeCacheWrite.current = undefined;
  beginNewChatFromPullRequest({
    environmentId: EnvironmentId.make("env"),
    projectId: ProjectId.make("project"),
    pullRequestReference,
  });
});

const send = (overrides: { readonly isGitRepo?: boolean } = {}) => {
  const draft = appAtomRegistry.get(newChatDraftAtom);
  if (draft === null) throw new Error("no draft");
  return startNewChat({
    draft: { ...draft, threadId: ThreadId.make("thread") },
    text: "hello",
    attachments: [],
    currentBranch: "main",
    isGitRepo: overrides.isGitRepo ?? true,
    tracksGitRepositories: false,
  });
};

it("offers the existing share and a fresh conversation when Compose has one saved draft", async () => {
  const ref = {
    environmentId: EnvironmentId.make("env"),
    threadId: ThreadId.make("shared"),
  };
  const projectId = ProjectId.make("project");
  const choose = vi.fn(async () => 1);
  await expect(chooseNewChatDraft(choose)).resolves.toEqual({ kind: "new" });
  expect(choose).not.toHaveBeenCalled();

  await rememberSharedNewChat(ref, projectId);
  const draft = { ...ref, projectId };
  await expect(chooseNewChatDraft(choose)).resolves.toEqual({ kind: "new" });
  expect(choose).toHaveBeenCalledWith([draft]);
  await expect(chooseNewChatDraft(async () => 0)).resolves.toEqual({ kind: "resume", draft });
  await expect(chooseNewChatDraft(async () => -1)).resolves.toEqual({ kind: "cancel" });
  expect(readSharedNewChats()).toEqual([draft]);
});

it("starts a pull request chat switched to the current checkout without the pull request", async () => {
  updateNewChat({ workspaceMode: "local" });
  await send();
  expect(enqueueNewChat.mock.calls[0]?.[0]).toMatchObject({ workspaceMode: "local" });
  expect(enqueueNewChat.mock.calls[0]?.[0].pullRequestReference).toBeUndefined();
});

it("keeps the pull request when the draft switches back to a new worktree", async () => {
  updateNewChat({ workspaceMode: "local" });
  updateNewChat({ workspaceMode: "worktree" });
  await send();
  expect(enqueueNewChat.mock.calls[0]?.[0]).toMatchObject({
    workspaceMode: "worktree",
    pullRequestReference,
  });
});

it("drops the pull request when the project cannot take a worktree", async () => {
  await send({ isGitRepo: false });
  expect(enqueueNewChat.mock.calls[0]?.[0]).toMatchObject({ workspaceMode: "local" });
  expect(enqueueNewChat.mock.calls[0]?.[0].pullRequestReference).toBeUndefined();
});

it("sends a referenced worktree without preparing another one and forgets it on checkout change", async () => {
  beginNewChat();
  updateNewChat({
    environmentId: EnvironmentId.make("env"),
    projectId: ProjectId.make("project"),
    workspaceMode: "local",
    referenceWorktree: { path: "/work/parser", branch: "parser" },
  });
  await send();
  expect(enqueueNewChat.mock.calls[0]?.[0]).toMatchObject({
    workspaceMode: "local",
    worktreePath: "/work/parser",
    branch: "parser",
  });
  updateNewChat({ workspaceMode: "local" });
  await send();
  expect(enqueueNewChat.mock.calls[1]?.[0]).toMatchObject({
    workspaceMode: "local",
    branch: "main",
  });
  expect(enqueueNewChat.mock.calls[1]?.[0]).not.toHaveProperty("worktreePath");
});

it("opens a durably imported share under its original draft ID after launch", async () => {
  const ref = { environmentId: EnvironmentId.make("env"), threadId: ThreadId.make("imported") };
  const projectId = ProjectId.make("project");
  await rememberSharedNewChat(ref, projectId);
  appAtomRegistry.set(newChatDraftAtom, null);
  beginNewChat({ restoreShared: true });
  const draft = appAtomRegistry.get(newChatDraftAtom);
  expect(draft).toMatchObject({ ...ref, projectId });
  if (draft === null) throw new Error("no recovered draft");
  await startNewChat({
    draft,
    text: "Shared note",
    attachments: [],
    currentBranch: "main",
    isGitRepo: true,
    tracksGitRepositories: false,
  });
  expect(readSharedNewChat()).toBeNull();
});

it("keeps the import in the composer after choosing another server and restarting", async () => {
  const threadId = ThreadId.make("shared");
  const environmentId = EnvironmentId.make("first");
  const other = EnvironmentId.make("second");
  await rememberSharedNewChat({ environmentId, threadId }, null);
  beginNewChat({ restoreShared: true });
  setComposerDraftText(`${environmentId}:${threadId}`, "Shared note");
  expect(await selectNewChatDestination({ environmentId: other, projectId: null })).toBe(true);
  expect(readComposerDraft(`${other}:${threadId}`).text).toBe("Shared note");
  expect(readComposerDraft(`${environmentId}:${threadId}`).text).toBe("");
  appAtomRegistry.set(newChatDraftAtom, null);
  beginNewChat({ restoreShared: true });
  expect(appAtomRegistry.get(newChatDraftAtom)).toMatchObject({ environmentId: other, threadId });
});

it("keeps both completed shares available and clears only the one that is sent", async () => {
  const first = { environmentId: EnvironmentId.make("alpha"), threadId: ThreadId.make("one") };
  const second = { environmentId: EnvironmentId.make("beta"), threadId: ThreadId.make("two") };
  const projectId = ProjectId.make("project");
  await rememberSharedNewChat(first, projectId);
  await rememberSharedNewChat(second, projectId);
  expect(readSharedNewChats()).toEqual([
    { ...second, projectId },
    { ...first, projectId },
  ]);
  beginNewChat({ restoreShared: true });
  const draft = appAtomRegistry.get(newChatDraftAtom);
  if (draft === null) throw new Error("no recovered draft");
  await startNewChat({
    draft,
    text: "Second share",
    attachments: [],
    currentBranch: null,
    isGitRepo: null,
    tracksGitRepositories: false,
  });
  expect(readSharedNewChats()).toEqual([{ ...first, projectId }]);
});

it("keeps the original share when the composer changes during a server move", async () => {
  const ref = { environmentId: EnvironmentId.make("old"), threadId: ThreadId.make("shared") };
  await rememberSharedNewChat(ref, null);
  beginNewChat({ restoreShared: true });
  const sourceKey = `${ref.environmentId}:${ref.threadId}`;
  setComposerDraftText(sourceKey, "Keep this draft");
  const started = Promise.withResolvers<void>();
  const pause = Promise.withResolvers<void>();
  beforeCacheWrite.current = async (path) => {
    if (path === "composer-drafts.json") {
      started.resolve();
      await pause.promise;
    }
  };
  const move = selectNewChatDestination({
    environmentId: EnvironmentId.make("new"),
    projectId: null,
  });
  await started.promise;
  beginNewChat();
  pause.resolve();
  expect(await move).toBe(false);
  expect(readComposerDraft(sourceKey).text).toBe("Keep this draft");
  expect(readSharedNewChat()).toMatchObject(ref);
  expect(appAtomRegistry.get(newChatDraftAtom)?.threadId).toBe(ThreadId.make("thread"));
});
