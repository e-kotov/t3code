import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { getGT, initializeGT, type GT } from "gt-react-native/testing";
import en from "../../i18n/translations/en.json";
import { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { makeThreadShellFixture } from "../../test-fixtures";
import { useNewThreadReferenceMenu } from "./useNewThreadReferenceMenu";

const state = vi.hoisted(() => ({
  select: vi.fn(),
  gt: undefined as GT | undefined,
  projects: [] as { id: string; environmentId: string; isScratch?: true }[],
}));
// The harness invokes the hook directly; use the real translator without a React provider.
vi.mock("gt-react-native", async (importOriginal) => ({
  ...(await importOriginal<typeof import("gt-react-native")>()),
  useGT: () => state.gt!,
}));
vi.mock("../../state/atom-registry", () => ({
  appAtomRegistry: {
    get: (ref: { environmentId: string; projectId: string }) =>
      state.projects.find(
        (project) => project.environmentId === ref.environmentId && project.id === ref.projectId,
      ) ?? null,
  },
}));
vi.mock("../../state/projects", () => ({
  environmentProjects: { projectAtom: (ref: unknown) => ref },
}));
beforeEach(async () => {
  state.projects = [];
  state.gt = await getGT();
  state.select.mockClear();
});
afterEach(() => initializeGT({ defaultLocale: "en" }));
vi.mock("../layout/workspace/useSelectWorkspaceDetail", () => ({
  useSelectWorkspaceDetail: () => state.select,
}));
vi.mock("../../lib/uuid", () => ({ uuidv4: () => "new-request" }));

it.each(["new-thread-in-project", "new-thread-with-reference"])(
  "offers %s without Git and preserves the selected workspace",
  (action) => {
    state.select.mockClear();
    const thread = makeThreadShellFixture({
      environmentId: EnvironmentId.make("remote"),
      projectId: ProjectId.make("selected-project"),
      id: ThreadId.make("selected-thread"),
      title: "Selected conversation",
      branch: null,
      worktreePath: null,
    });
    const menu = useNewThreadReferenceMenu(thread);
    expect(menu.actions.map((item) => [item.id, item.title])).toEqual([
      ["new-thread-in-project", "New thread"],
      ["new-thread-with-reference", "New thread with reference"],
    ]);
    expect(menu.handleAction(action)).toBe(true);
    const draft = state.select.mock.calls[0]?.[0].params.draft;
    expect(draft.worktreePath).toBeNull();
    expect(draft).toMatchObject({
      requestId: "new-request",
      environmentId: thread.environmentId,
      projectId: thread.projectId,
      branch: null,
      worktreePath: null,
    });
    if (action === "new-thread-with-reference") {
      expect(draft.referenceThread).toMatchObject({
        kind: "thread",
        environmentId: thread.environmentId,
        threadId: thread.id,
        title: thread.title,
      });
    } else {
      expect(draft).not.toHaveProperty("referenceThread");
    }
  },
);

it("keeps Git creation with the existing branch action and ignores unrelated actions", () => {
  state.select.mockClear();
  const menu = useNewThreadReferenceMenu(makeThreadShellFixture({ branch: "feature" }));
  expect(menu.actions.map((item) => [item.id, item.title])).toEqual([
    ["new-thread-with-reference", "New thread on feature with reference"],
  ]);
  expect(menu.handleAction("rename")).toBe(false);
  expect(state.select).not.toHaveBeenCalled();
});

it.each(["new-thread-in-project", "new-thread-with-reference"])(
  "allocates a fresh scratch workspace for %s",
  (action) => {
    const thread = makeThreadShellFixture({
      environmentId: EnvironmentId.make("remote"),
      projectId: ProjectId.make("scratch"),
      id: ThreadId.make("old-scratch-thread"),
      title: "Scratch source",
      branch: null,
      worktreePath: "/scratch/old-thread",
    });
    state.projects = [
      { environmentId: "other", id: thread.projectId },
      { environmentId: thread.environmentId, id: thread.projectId, isScratch: true },
    ];
    const menu = useNewThreadReferenceMenu(thread);
    expect(menu.handleAction(action)).toBe(true);
    const draft = state.select.mock.calls[0]?.[0].params.draft;
    expect(draft.worktreePath).toBeNull();
    expect(draft).toMatchObject({
      environmentId: thread.environmentId,
      projectId: thread.projectId,
      branch: null,
      worktreePath: null,
    });
    if (action === "new-thread-with-reference") {
      expect(draft.referenceThread).toMatchObject({
        environmentId: thread.environmentId,
        threadId: thread.id,
      });
    } else {
      expect(draft).not.toHaveProperty("referenceThread");
    }
  },
);

it("does not treat a matching project ID on another environment as scratch", () => {
  const thread = makeThreadShellFixture({
    environmentId: EnvironmentId.make("remote"),
    projectId: ProjectId.make("project"),
    id: ThreadId.make("detached-thread"),
    title: "Detached source",
    branch: null,
    worktreePath: "/detached-worktree",
  });
  state.projects = [
    { environmentId: "other", id: thread.projectId, isScratch: true },
    { environmentId: thread.environmentId, id: thread.projectId },
  ];
  useNewThreadReferenceMenu(thread).handleAction("new-thread-in-project");
  expect(state.select.mock.calls[0]?.[0].params.draft.worktreePath).toBe("/detached-worktree");
});

it.each(["new-thread-in-project", "new-thread-with-reference"])(
  "uses current scratch metadata when %s is selected from an already-open menu",
  (action) => {
    const thread = makeThreadShellFixture({
      environmentId: EnvironmentId.make("remote"),
      projectId: ProjectId.make("scratch"),
      id: ThreadId.make("old-scratch-thread"),
      title: "Scratch source",
      branch: null,
      worktreePath: "/scratch/old-thread",
    });
    const menu = useNewThreadReferenceMenu(thread);
    state.projects = [
      { environmentId: thread.environmentId, id: thread.projectId, isScratch: true },
    ];
    expect(menu.handleAction(action)).toBe(true);
    const draft = state.select.mock.calls[0]?.[0].params.draft;
    expect(draft.worktreePath).toBeNull();
    expect(draft.branch).toBeNull();
    expect(Boolean(draft.referenceThread)).toBe(action === "new-thread-with-reference");
  },
);

it("opens a draft in the selected scope when its project is not in the client cache", () => {
  const thread = makeThreadShellFixture({
    environmentId: EnvironmentId.make("remote"),
    projectId: ProjectId.make("missing-project"),
    id: ThreadId.make("orphan-thread"),
    title: "Orphan source",
    branch: null,
    worktreePath: "/old-folder",
  });
  useNewThreadReferenceMenu(thread).handleAction("new-thread-in-project");
  expect(state.select.mock.calls[0]?.[0].params.draft).toMatchObject({
    environmentId: thread.environmentId,
    projectId: thread.projectId,
    worktreePath: "/old-folder",
  });
});

it("resolves localized menu copy and interpolates the branch without changing action IDs", async () => {
  const values = [
    ["New thread", "Neuer Thread"],
    ["New thread with reference", "Neuer Thread mit Referenz"],
    [
      ["New thread on ", ["value1"], " with reference"],
      ["Neuer Thread auf ", ["value1"], " mit Referenz"],
    ],
  ] as const;
  const translations = Object.fromEntries(
    values.flatMap(([source, translated]) => {
      const keys = Object.entries(en).filter(
        ([, value]) => JSON.stringify(value) === JSON.stringify(source),
      );
      expect(keys.length).toBeGreaterThan(0);
      return keys.map(([key]) => [key, translated]);
    }),
  );
  initializeGT({ defaultLocale: "en", locale: "de", translations: { de: translations } });
  state.gt = await getGT();
  const withoutBranch = useNewThreadReferenceMenu(makeThreadShellFixture({ branch: null }));
  expect(withoutBranch.actions.map((item) => [item.id, item.title])).toEqual([
    ["new-thread-in-project", "Neuer Thread"],
    ["new-thread-with-reference", "Neuer Thread mit Referenz"],
  ]);
  const withBranch = useNewThreadReferenceMenu(makeThreadShellFixture({ branch: "feature/test" }));
  expect(withBranch.actions.map((item) => [item.id, item.title])).toEqual([
    ["new-thread-with-reference", "Neuer Thread auf feature/test mit Referenz"],
  ]);
});
