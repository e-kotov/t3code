import { pullRequestComposerContext } from "@t3tools/client-runtime/pull-request-agent-tasks";
import { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { DEFAULT_SERVER_SETTINGS } from "@t3tools/contracts/settings";
import * as Atom from "effect/reactivity/Atom";
import { beforeEach, expect, it, vi } from "vite-plus/test";

const { enqueueNewChat, restoreDraftAttachments, saved } = vi.hoisted(() => ({
  saved: {
    config: null as object | null,
    preferences: { useLastProjectForNewThreads: false, lastThreadProject: null } as object,
  },
  enqueueNewChat: vi.fn<typeof import("./threadOutbox.ts").enqueueNewChat>(async () => ({
    queued: true,
  })),
  restoreDraftAttachments: vi.fn(),
}));
const { deviceCache, beforeCacheWrite, draftFiles, loadSharedDraftFiles } = vi.hoisted(() => ({
  deviceCache: new Map<string, string>(),
  draftFiles: new Map<string, ReadonlyArray<import("./composerAttachments.ts").DraftAttachment>>(),
  beforeCacheWrite: { current: undefined as ((path: string) => Promise<void>) | undefined },
  loadSharedDraftFiles: vi.fn(async () => {}),
}));

const photo = {
  id: "photo",
  path: "composer-attachments/photo.png",
  name: "photo.png",
  mimeType: "image/png",
  sizeBytes: 10,
  kind: "image",
  width: 1,
  height: 1,
  thumbnailPath: "",
};
const sentShare = { ...photo, kind: "image" as const, id: `share_${"3".repeat(64)}_0` };
const laterShare = { ...photo, kind: "image" as const, id: `share_${"4".repeat(64)}_0` };

vi.mock("../platform/native.ts", () => ({
  randomUUID: () => "thread",
  t3Platform: () => ({
    readCacheFileSync: (path: string) => deviceCache.get(path),
    readCacheFile: async (path: string) => {
      if (deviceCache.has(path) || path !== "composer-drafts.json") return deviceCache.get(path);
      const draft = appAtomRegistry.get(newChatDraftAtom);
      const newChat = { ...draft, threadId: "unsent", baseBranch: "release" };
      return JSON.stringify({
        version: 1,
        drafts: {
          "env:existing": { text: "Follow-up" },
          "env:queued": {
            text: "Queued",
            newChat: { ...newChat, threadId: "queued" },
            newChatPicks: { attachments: [photo] },
          },
          "env:sent": {
            text: "Sent",
            newChat: { ...newChat, threadId: "sent" },
            newChatPicks: { attachments: [sentShare] },
          },
          "env:unsent": {
            text: "Check the build",
            newChat,
            newChatPicks: {
              modelSelection: { instanceId: "claude", model: "haiku" },
              runtimeMode: "approval-required",
              attachments: [photo],
            },
          },
        },
      });
    },
    writeCacheFile: async (path: string, value: string) => {
      await beforeCacheWrite.current?.(path);
      deviceCache.set(path, value);
    },
  }),
}));
const emptyAttachments: readonly never[] = [];
vi.mock("./composerAttachments.ts", () => ({
  draftAttachmentsAtom: () => Atom.make([]),
  readDraftAttachments: (key: string) => draftFiles.get(key) ?? emptyAttachments,
  flushSharedDraftFiles: async () => {},
  loadSharedDraftFiles,
  detachDraftAttachments: (
    key: string,
    _environment: EnvironmentId,
    files: ReadonlyArray<{ id: string }>,
  ) =>
    draftFiles.set(
      key,
      (draftFiles.get(key) ?? []).filter(({ id }) => !files.some((file) => file.id === id)),
    ),
  suspendDraftAttachmentUploads: () => () => {},
  restoreDraftAttachments,
}));
vi.mock("../features/notifications/pushRegistration.ts", () => ({
  armLiveActivityForLocalWork: () => {},
}));
vi.mock("../i18n/messages.ts", () => ({ m: String }));
vi.mock("./newThreadProject.ts", () => ({ readNewChatSeed: (seed: object) => seed }));
vi.mock("./preferences.ts", () => ({
  readPreferences: () => saved.preferences,
  savePreferences: async (patch: object) => {
    saved.preferences = { ...saved.preferences, ...patch };
  },
}));
vi.mock("./server.ts", () => ({
  serverEnvironment: { configValueAtom: () => Atom.make(() => saved.config) },
}));
vi.mock("./threadOutbox.ts", () => ({
  enqueueNewChat,
  pendingTasksAtom: Atom.make([]),
  threadOutboxAtom: Atom.make([]),
  startThreadOutbox: vi.fn(async () => true).mockImplementationOnce(() => outboxReady.promise),
  threadPendingMessageAtom: (key: string) => (key === "env:queued" ? queued : Atom.make(null)),
}));
vi.mock("./threads.ts", () => ({
  environmentThreadShells: {
    threadShellAtom: ({ threadId }: { threadId: string }) =>
      Atom.make(threadId === "sent" ? {} : null),
  },
  composerSettingsAtom: ({ threadId }: { readonly threadId: string }) =>
    threadId === "unsent"
      ? unsentSettings
      : threadId === "unpicked"
        ? Atom.make({})
        : threadId === "picked"
          ? Atom.make({ modelSelection: lastUsed })
          : Atom.make({ modelSelection: { instanceId: "codex", model: "gpt-5" } }),
  environmentProjects: {
    projectAtom: () =>
      Atom.make({ id: "project", title: "Project", workspaceRoot: "/repo", scripts: [] }),
  },
}));

import { forkDraftWorkspaceProject } from "../features/files/forkDraftWorkspaceProject.ts";
import * as drafts from "./composerDrafts.ts";
import {
  beginNewChat,
  beginNewChatFromPullRequest,
  newChatDraftAtom,
  newChatSent,
  pendingTasksAtom,
  resetNewChat,
  selectNewChatProject,
  restoreUnsentNewChats,
  sendNewChat,
  selectNewChatDestination,
  selectNewChatProjectDestination,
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
import { addPullRequestContext } from "./reviewComments.ts";

const lastUsed = {
  instanceId: "claudeAgent",
  model: "fable",
  options: [{ id: "effort", value: "max" }],
};
const unsentSettings = Atom.make<object>({}).pipe(Atom.keepAlive);
const queued = Atom.make<object | null>({}).pipe(Atom.keepAlive);
const outboxReady = Promise.withResolvers<boolean>();

const pullRequestReference = "https://github.com/acme/repo/pull/123";

beforeEach(() => {
  enqueueNewChat.mockClear();
  deviceCache.clear();
  draftFiles.clear();
  loadSharedDraftFiles.mockClear();
  restoreDraftAttachments.mockClear().mockImplementation((key, _environment, files) => {
    const ids = new Set(files.map(({ id }: { id: string }) => id));
    draftFiles.set(key, [
      ...files,
      ...(draftFiles.get(key) ?? []).filter(({ id }) => !ids.has(id)),
    ]);
  });
  beforeCacheWrite.current = undefined;
  beginNewChatFromPullRequest({
    environmentId: EnvironmentId.make("env"),
    projectId: ProjectId.make("project"),
    pullRequestReference,
  });
});

const send = (overrides: { readonly isGitRepo?: boolean; readonly threadId?: string } = {}) => {
  const draft = appAtomRegistry.get(newChatDraftAtom);
  if (draft === null) throw new Error("no draft");
  return startNewChat({
    draft: { ...draft, threadId: ThreadId.make(overrides.threadId ?? "thread") },
    text: "hello",
    attachments: [],
    currentBranch: "main",
    isGitRepo: overrides.isGitRepo ?? true,
    tracksGitRepositories: false,
  });
};

it("reopens only the unsent draft and leaves its content on its environment when switching", async () => {
  const pending = () => appAtomRegistry.get(pendingTasksAtom(undefined));
  const shared = { ...photo, kind: "image" as const, id: `share_${"0".repeat(64)}_0` };
  draftFiles.set("env:unsent", [shared]);
  draftFiles.set("env:sent", [sentShare, laterShare]);
  const sentRef = { environmentId: EnvironmentId.make("env"), threadId: ThreadId.make("sent") };
  await rememberSharedNewChat(sentRef, ProjectId.make("project"));

  const restoring = restoreUnsentNewChats();
  await drafts.waitForComposerDraftsLoaded();
  expect(pending()).toEqual([]);
  outboxReady.resolve(false);
  await restoring;
  expect(pending()).toEqual([]);
  expect(restoreDraftAttachments).not.toHaveBeenCalled();
  const saved = drafts.readComposerDraft("env:unsent").newChat!;
  const fresh = { ...saved, threadId: ThreadId.make("fresh") };
  drafts.setComposerDraftText("env:fresh", "Typed offline");
  drafts.setNewChatTarget(fresh, { runtimeMode: "approval-required", attachments: [] });
  expect(pending()).toMatchObject([{ title: "Typed offline", draft: fresh }]);
  loadSharedDraftFiles.mockRejectedValueOnce(new Error("share cache unavailable"));
  await restoreUnsentNewChats();
  expect(appAtomRegistry.get(unsentSettings)).toEqual({
    modelSelection: { instanceId: "claude", model: "haiku" },
    runtimeMode: "approval-required",
  });
  expect(restoreDraftAttachments).toHaveBeenCalledWith("env:unsent", "env", [photo]);
  expect(restoreDraftAttachments).toHaveBeenCalledTimes(1);
  expect(draftFiles.get("env:unsent")).toEqual([photo, shared]);
  expect(readSharedNewChat(sentRef)).not.toBeNull();
  // Normal restoration has already succeeded. Only the unresolved share cleanup retries.
  await restoreUnsentNewChats();
  appAtomRegistry.set(queued, null);
  expect(appAtomRegistry.get(pendingTasksAtom("env:unsent"))).toMatchObject([{ draft: fresh }]);
  expect(drafts.readComposerDraft("env:sent")).toEqual({ text: "Sent", records: [] });
  expect(readSharedNewChat(sentRef)).toBeNull();
  expect(draftFiles.get("env:sent")).toEqual([laterShare]);
  drafts.forgetNewChatTarget("env:fresh");
  expect(saved.baseBranch).toBe("release");
  expect(pending()).toMatchObject([{ title: "Check the build", draft: saved }]);

  appAtomRegistry.set(newChatDraftAtom, saved);
  const other = EnvironmentId.make("other");
  updateNewChat({ environmentId: other, projectId: null });
  expect(drafts.readComposerDraft("env:unsent").text).toBe("Check the build");
  selectNewChatProject(other, ProjectId.make("next"));
  expect(drafts.readComposerDraft("other:unsent")).toEqual({ text: "", records: [] });
  expect(pending()).toMatchObject([
    { title: "Check the build", draftKey: "env:unsent", draft: saved },
  ]);
  drafts.setComposerDraftText("env:unsent", " ");
  expect(pending()).toEqual([]);
});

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

it("keeps the pull request across workspace switches until a base branch is picked", async () => {
  updateNewChat({ workspaceMode: "local" });
  updateNewChat({ workspaceMode: "worktree" });
  await send();
  expect(enqueueNewChat.mock.calls[0]?.[0]).toMatchObject({
    workspaceMode: "worktree",
    pullRequestReference,
  });

  updateNewChat({ baseBranch: "release", pullRequestReference: undefined });
  // An undefined key would fail the saved draft's schema.
  expect(appAtomRegistry.get(newChatDraftAtom)).not.toHaveProperty("pullRequestReference");
  await send();
  expect(enqueueNewChat.mock.calls[1]?.[0]).toMatchObject({ branch: "release" });
  expect(enqueueNewChat.mock.calls[1]?.[0].pullRequestReference).toBeUndefined();
});

it("keeps worktree picks only when reselecting the same project on the same environment", async () => {
  const projectId = ProjectId.make("project");
  updateNewChat({ baseBranch: "release", repositories: ["api"], pullRequestReference: undefined });
  selectNewChatProject(EnvironmentId.make("env"), projectId);
  await send();
  expect(enqueueNewChat.mock.calls[0]?.[0]).toMatchObject({
    branch: "release",
    repositories: ["api"],
  });

  selectNewChatProject(EnvironmentId.make("other"), projectId);
  expect(appAtomRegistry.get(newChatDraftAtom)).toMatchObject({
    baseBranch: null,
    repositories: null,
  });
});

it("keeps all worktree picks through the durable project reselect, not a different project or server", async () => {
  const environmentId = EnvironmentId.make("env");
  const projectId = ProjectId.make("project");
  const referenceWorktree = { path: "/repo/worktree", branch: "release" };
  updateNewChat({ baseBranch: "release", repositories: ["api"], referenceWorktree });
  expect(await selectNewChatProjectDestination(environmentId, projectId)).toBe(true);
  expect(appAtomRegistry.get(newChatDraftAtom)).toMatchObject({
    baseBranch: "release",
    repositories: ["api"],
    pullRequestReference,
    referenceWorktree,
  });
  expect(await selectNewChatProjectDestination(environmentId, ProjectId.make("other"))).toBe(true);
  expect(appAtomRegistry.get(newChatDraftAtom)).toMatchObject({
    baseBranch: null,
    repositories: null,
  });
  expect(appAtomRegistry.get(newChatDraftAtom)).not.toHaveProperty("pullRequestReference");
  expect(appAtomRegistry.get(newChatDraftAtom)).not.toHaveProperty("referenceWorktree");
  updateNewChat({ baseBranch: "release", repositories: ["api"], referenceWorktree });
  expect(
    await selectNewChatProjectDestination(EnvironmentId.make("other"), ProjectId.make("other")),
  ).toBe(true);
  expect(appAtomRegistry.get(newChatDraftAtom)).toMatchObject({
    baseBranch: null,
    repositories: null,
  });
  expect(appAtomRegistry.get(newChatDraftAtom)).not.toHaveProperty("referenceWorktree");
});

it("keeps a recovered shared draft's choices when reselecting its project durably", async () => {
  const ref = {
    environmentId: EnvironmentId.make("shared-env"),
    threadId: ThreadId.make("shared-project"),
  };
  const projectId = ProjectId.make("project");
  await rememberSharedNewChat(ref, projectId);
  beginNewChat({ restoreShared: true });
  setComposerDraftText(`${ref.environmentId}:${ref.threadId}`, "Shared draft");
  updateNewChat({ baseBranch: "release", repositories: ["api"] });
  expect(await selectNewChatProjectDestination(ref.environmentId, projectId)).toBe(true);
  expect(appAtomRegistry.get(newChatDraftAtom)).toMatchObject({
    ...ref,
    projectId,
    baseBranch: "release",
    repositories: ["api"],
  });
  expect(readSharedNewChat()).toMatchObject({ ...ref, projectId });
  expect(readComposerDraft(`${ref.environmentId}:${ref.threadId}`).text).toBe("Shared draft");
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
  const ordinary = { ...photo, kind: "image" as const };
  const shared = { ...ordinary, id: `share_${"1".repeat(64)}_0` };
  draftFiles.set(sourceKey, [ordinary, shared]);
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
    projectId: ProjectId.make("project"),
  });
  await started.promise;
  beginNewChat();
  pause.resolve();
  expect(await move).toBe(false);
  expect(readComposerDraft(sourceKey).text).toBe("Keep this draft");
  expect(readComposerDraft(`new:${ref.threadId}`).text).toBe("");
  expect(draftFiles.get(sourceKey)).toEqual([ordinary, shared]);
  expect(draftFiles.get(`new:${ref.threadId}`)).toEqual([]);
  expect(restoreDraftAttachments).toHaveBeenCalledWith(`new:${ref.threadId}`, "new", [shared]);
  expect(restoreDraftAttachments).not.toHaveBeenCalledWith(`new:${ref.threadId}`, "new", [
    ordinary,
    shared,
  ]);
  expect(readSharedNewChat()).toMatchObject(ref);
  expect(appAtomRegistry.get(newChatDraftAtom)?.threadId).toBe(ThreadId.make("thread"));
});

it("keeps the pull request chip for retry when the outbox could not be read", async () => {
  const ref = { environmentId: EnvironmentId.make("env"), threadId: ThreadId.make("thread") };
  const chip = pullRequestComposerContext(
    {
      number: 123,
      title: "Fix the build",
      url: pullRequestReference,
      headBranch: "fix-build",
      baseBranch: "main",
      state: "open",
      isDraft: false,
    },
    "pr-123",
  );
  addPullRequestContext(ref, chip);
  enqueueNewChat.mockResolvedValueOnce(null);

  expect((await send()).failure).toEqual(expect.any(String));
  expect((await send()).failure).toBeNull();
  expect(enqueueNewChat.mock.calls[1]?.[0].context?.records).toEqual([chip]);
});

it("holds an incoming share until the sent draft is reset, and releases it when the send throws", async () => {
  const sent = appAtomRegistry.get(newChatDraftAtom)!;
  const outbox = Promise.withResolvers<{ readonly queued: boolean }>();
  enqueueNewChat.mockReturnValueOnce(outbox.promise);
  const sending = sendNewChat(sent.threadId, async () => {
    await send();
    resetNewChat(sent);
  });
  const shareTarget = newChatSent(sent.threadId).then(() => appAtomRegistry.get(newChatDraftAtom));
  outbox.resolve({ queued: true });
  expect(await shareTarget).not.toBe(sent);
  await sending;

  const failing = sendNewChat(sent.threadId, () => Promise.reject(new Error("disk full")));
  await newChatSent(sent.threadId);
  await expect(failing).rejects.toThrow("disk full");
});

it("starts a new chat on the model and options the last one was sent with", async () => {
  const provider = (instanceId: string, model: string) => ({
    instanceId,
    driver: instanceId,
    enabled: true,
    installed: true,
    auth: { status: "authenticated" },
    models: [{ slug: model, name: model, isCustom: false, isDefault: true, capabilities: null }],
  });
  saved.config = {
    settings: DEFAULT_SERVER_SETTINGS,
    providers: [provider("codex", "gpt-5"), provider("claudeAgent", "fable")],
  };
  await send({ threadId: "picked" });
  await send({ threadId: "unpicked" });
  expect(enqueueNewChat.mock.calls[0]?.[0].modelSelection).toEqual(lastUsed);
  expect(enqueueNewChat.mock.calls[1]?.[0].modelSelection).toEqual(lastUsed);
});

it("only uses a draft workspace project for the exact environment and thread", () => {
  const environmentId = EnvironmentId.make("one");
  const threadId = ThreadId.make("shared-id");
  const projectId = ProjectId.make("project");
  const ref = { environmentId, threadId };
  const draft = { ...ref, projectId };
  expect(forkDraftWorkspaceProject(draft, ref)).toBe(projectId);
  expect(
    forkDraftWorkspaceProject(draft, { ...ref, environmentId: EnvironmentId.make("two") }),
  ).toBe(null);
  expect(forkDraftWorkspaceProject(draft, { ...ref, threadId: ThreadId.make("other") })).toBe(null);
  expect(forkDraftWorkspaceProject({ ...draft, environmentId: null }, ref)).toBe(null);
  expect(forkDraftWorkspaceProject({ ...draft, projectId: null }, ref)).toBe(null);
  expect(forkDraftWorkspaceProject(null, ref)).toBe(null);
});
