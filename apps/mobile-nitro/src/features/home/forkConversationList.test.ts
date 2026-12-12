import { machineGroupKey } from "@t3tools/client-runtime/state/machine-group-collapse";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import {
  buildThreadListV2Items,
  buildThreadListV2ListItems,
  type ThreadListV2ListItem,
} from "@t3tools/client-runtime/state/thread-list";
import { previewThreads } from "@t3tools/client-runtime/thread-row-preview-threads";
import { EnvironmentId, ProviderInstanceId, ThreadId } from "@t3tools/contracts";
import { describe, expect, it } from "@effect/vitest";

import {
  arrangeForkConversationItems,
  arrangeForkConversationLayout,
  configureForkProjectFolders,
  countOpenThreadsByMachine,
  decodeForkConversationOptions,
  DEFAULT_FORK_CONVERSATION_OPTIONS,
  encodeForkConversationOptions,
  forkConversationFilterGroups,
  type ForkConversationListItem,
  type ForkConversationOptions,
  type ForkPendingTask,
  type ForkListArrangement,
  machineFilterLabel,
  moveMachineInOrder,
} from "./forkConversationList.ts";

type Item = ThreadListV2ListItem<ForkPendingTask>;

const NOW = "2026-06-02T12:00:00.000Z";
const NOW_MS = Date.parse(NOW);
const machineA = EnvironmentId.make("machine-a");
const machineB = EnvironmentId.make("machine-b");
const sample = previewThreads({
  environmentId: machineA,
  providerInstanceId: ProviderInstanceId.make("codex"),
  now: NOW_MS,
  random: null,
})[2]!.thread;

function thread(
  id: string,
  overrides: Partial<EnvironmentThreadShell> = {},
): EnvironmentThreadShell {
  return {
    ...sample,
    id: ThreadId.make(id),
    title: id,
    environmentId: machineA,
    lineage: { ...sample.lineage, rootThreadId: ThreadId.make(id) },
    pinnedAt: null,
    settledOverride: null,
    snoozedUntil: null,
    archivedAt: null,
    runtime: null,
    latestRun: null,
    remoteWorking: false,
    hasPendingApprovals: false,
    hasPendingUserInput: false,
    pendingSubagentRequest: null,
    ...overrides,
  };
}

const options = (patch: Partial<ForkConversationOptions> = {}): ForkConversationOptions => ({
  ...DEFAULT_FORK_CONVERSATION_OPTIONS,
  ...patch,
});

const isWorking = (shell: EnvironmentThreadShell) => shell.remoteWorking === true;

function layoutOf(threads: ReadonlyArray<EnvironmentThreadShell>) {
  return buildThreadListV2Items({
    threads,
    environmentId: null,
    searchQuery: "",
    now: NOW,
    workingShelfEnabled: true,
    workingShelfExpanded: true,
    settledShelfExpanded: true,
    isWorking,
  });
}

function rowsOf(layout: ReturnType<typeof layoutOf>) {
  return buildThreadListV2ListItems({
    ...layout,
    pendingTasks: [],
    workingShelfExpanded: true,
    settledShelfExpanded: true,
  });
}

const ids = (items: ReadonlyArray<ForkConversationListItem>) =>
  items.map((item) =>
    item.type === "v2-thread"
      ? item.item.thread.id
      : item.type === "fork-machine-header"
        ? `[${item.environmentId}:${item.section}]`
        : item.type,
  );

const pinned = thread("pinned", { pinnedAt: NOW, createdAt: "2026-05-01T00:00:00.000Z" });
const oldest = thread("oldest", { createdAt: "2026-05-02T00:00:00.000Z" });
const middle = thread("middle", { createdAt: "2026-05-03T00:00:00.000Z" });
const newest = thread("newest", { createdAt: "2026-05-04T00:00:00.000Z" });
const working = thread("working", { remoteWorking: true, createdAt: "2026-05-05T00:00:00.000Z" });
const settled = thread("settled", { settledOverride: "settled" });

describe("arrangeForkConversationLayout", () => {
  it("returns the upstream layout itself at the default sort", () => {
    const layout = layoutOf([pinned, oldest, middle, newest, working, settled]);
    expect(arrangeForkConversationLayout(layout, options(), false, NOW_MS)).toBe(layout);
  });

  it("sorts the main list and keeps pinned rows first; a reversed sort inverts it", () => {
    const layout = layoutOf([oldest, pinned, newest, middle]);
    const byCreated = arrangeForkConversationLayout(
      layout,
      options({ sortOrder: "created_at" }),
      false,
      NOW_MS,
    );
    expect(byCreated.items.map((item) => item.thread.id)).toEqual([
      "pinned",
      "newest",
      "middle",
      "oldest",
    ]);
    expect(byCreated.items.map((item) => item.isLast)).toEqual([false, false, false, true]);
    const reversed = arrangeForkConversationLayout(
      layout,
      options({ sortOrder: "created_at_reversed" }),
      false,
      NOW_MS,
    );
    expect(reversed.items.map((item) => item.thread.id)).toEqual([
      "pinned",
      "oldest",
      "middle",
      "newest",
    ]);
  });

  it("keeps only working threads and drops the parked shelves under Working only", () => {
    const layout = layoutOf([pinned, oldest, working, settled]);
    expect(layout.settledShelfHeaderIndex).not.toBeNull();
    const arranged = arrangeForkConversationLayout(
      layout,
      options({ workingOnly: true }),
      false,
      NOW_MS,
    );
    expect(arranged).toMatchObject({
      settledShelfHeaderIndex: null,
      settledCount: 0,
      hiddenSettledCount: 0,
      workingShelfHeaderIndex: 0,
    });
    const rows = rowsOf(arranged).map((entry) =>
      entry.type === "v2-thread" ? entry.item.thread.id : entry.type,
    );
    expect(rows).toEqual(["v2-working-shelf", "working"]);
  });

  it("sorts before taking the project folder preview", () => {
    const input = {
      groups: [
        {
          key: "project",
          memberProjectRefs: [{ environmentId: machineA, projectId: oldest.projectId }],
        },
      ],
      collapsedKeys: new Set<string>(),
      showAllKeys: new Set<string>(),
    };
    const plan = configureForkProjectFolders(
      [
        oldest,
        newest,
        middle,
        working,
        thread("earlier", { createdAt: "2026-04-04T00:00:00.000Z" }),
        thread("early", { createdAt: "2026-04-03T00:00:00.000Z" }),
        thread("earliest", { createdAt: "2026-04-02T00:00:00.000Z" }),
      ],
      input,
      options({ sortOrder: "created_at" }),
      false,
      NOW_MS,
    );
    const layout = buildThreadListV2Items({
      ...plan,
      environmentId: null,
      searchQuery: "",
      now: NOW,
      isWorking,
    });
    expect(layout.projectFolders?.[0]?.hiddenCount).toBe(1);
    expect(layout.items.map(({ thread }) => thread.id)).toEqual([
      "working",
      "newest",
      "middle",
      "oldest",
      "earlier",
      "early",
    ]);
  });

  it("keeps only working threads in project folders", () => {
    const filter = options({ workingOnly: true });
    const plan = configureForkProjectFolders(
      [oldest, working, settled],
      {
        groups: [
          {
            key: "project",
            memberProjectRefs: [{ environmentId: machineA, projectId: oldest.projectId }],
            keepEmpty: true,
          },
          { key: "empty", memberProjectRefs: [], keepEmpty: true },
        ],
        collapsedKeys: new Set<string>(),
        showAllKeys: new Set<string>(),
      },
      filter,
      false,
      NOW_MS,
    );
    const layout = buildThreadListV2Items({
      ...plan,
      environmentId: null,
      searchQuery: "",
      now: NOW,
      isWorking,
    });
    const shown = arrangeForkConversationLayout(layout, filter, false, NOW_MS);
    expect(shown.projectFolders?.map((folder) => folder.key)).toEqual(["project"]);
    expect(shown.items.map(({ thread }) => thread.id)).toEqual(["working"]);
  });

  it("leaves search results in rank order", () => {
    const layout = layoutOf([oldest, newest]);
    expect(
      arrangeForkConversationLayout(layout, options({ sortOrder: "created_at" }), true, NOW_MS),
    ).toBe(layout);
  });
});

type RowExtra = { readonly showTrailingDivider?: boolean };

const row = (shell: EnvironmentThreadShell, extra: RowExtra = {}) =>
  ({
    type: "v2-thread",
    key: `v2-thread:${shell.environmentId}:${shell.id}`,
    item: { thread: shell, variant: "card", snoozed: false, pinned: shell.pinnedAt !== null },
    showTrailingDivider: false,
    canMoveUp: true,
    canMoveDown: true,
    ...extra,
  }) as unknown as Item;

const arrangement = (patch: Partial<ForkListArrangement> = {}): ForkListArrangement => ({
  options: options(),
  searching: false,
  labels: new Map([
    [machineA, "Alpha"],
    [machineB, "Beta"],
  ]),
  machineKinds: new Map(),
  collapsedMachineGroups: [],
  selectedThreadKey: null,
  ...patch,
});

describe("arrangeForkConversationItems", () => {
  const onB = thread("on-b", { environmentId: machineB });
  const onA = thread("on-a");
  const workingShelf = {
    type: "v2-working-shelf",
    key: "v2-working-shelf",
    count: 1,
    expanded: true,
    disabled: false,
  } as const;

  it("leads with one machine header per machine when not grouping", () => {
    const items = arrangeForkConversationItems([row(onA), row(onB)], arrangement());
    expect(ids(items)).toEqual(["[machine-a:active]", "[machine-b:active]", "on-a", "on-b"]);
    expect(items.find((item) => item.type === "v2-thread")).toMatchObject({ canMoveUp: true });
  });

  it("keeps pinned rows movable under a sort and locks the sorted rows", () => {
    const items = arrangeForkConversationItems(
      [row(pinned), row(onA)],
      arrangement({ options: options({ sortOrder: "created_at" }) }),
    );
    expect(items.filter((item) => item.type === "v2-thread")).toMatchObject([
      { canMoveUp: true, canMoveDown: true },
      { canMoveUp: false, canMoveDown: false },
    ]);
  });

  it("groups each run by machine in the saved order and locks manual moves", () => {
    const items = arrangeForkConversationItems(
      [row(onA), row(onB), workingShelf, row(working)],
      arrangement({ options: options({ grouping: "machine", machineOrder: [machineB] }) }),
    );
    expect(ids(items)).toEqual([
      "[machine-b:active]",
      "on-b",
      "[machine-a:active]",
      "on-a",
      "v2-working-shelf",
      "[machine-a:working]",
      "working",
    ]);
    expect(items.filter((item) => item.type === "v2-thread")).toMatchObject([
      { canMoveUp: false, canMoveDown: false },
      { canMoveUp: false, canMoveDown: false },
      { canMoveUp: false, canMoveDown: false },
    ]);
  });

  it("hides a collapsed machine's rows except the open thread, but not while searching", () => {
    const second = thread("on-b-2", { environmentId: machineB });
    const input = [row(onA), row(onB), row(second)];
    const collapsed = arrangement({
      options: options({ grouping: "machine" }),
      collapsedMachineGroups: [machineGroupKey(machineB, "active")],
      selectedThreadKey: `${machineB}:on-b-2`,
    });
    const items = arrangeForkConversationItems(input, collapsed);
    expect(ids(items)).toEqual(["[machine-a:active]", "on-a", "[machine-b:active]", "on-b-2"]);
    expect(items[2]).toMatchObject({ collapsible: true, collapsed: true });
    expect(ids(arrangeForkConversationItems(input, { ...collapsed, searching: true }))).toEqual([
      "[machine-a:active]",
      "on-a",
      "[machine-b:active]",
      "on-b",
      "on-b-2",
    ]);
  });

  it("lifts the Working shelf above the main list behind a divider", () => {
    const items = arrangeForkConversationItems(
      [row(pinned), row(onA), workingShelf, row(working)],
      arrangement({ options: options({ workingFirst: true, grouping: "machine" }) }),
    );
    expect(ids(items)).toEqual([
      "[machine-a:pinned]",
      "pinned",
      "v2-working-shelf",
      "[machine-a:working]",
      "working",
      "fork-working-divider",
      "[machine-a:active]",
      "on-a",
    ]);
  });

  it("drops pending tasks under Working only and recomputes row dividers", () => {
    const pending = {
      type: "v2-pending",
      key: "v2-pending:task",
      pendingTask: { environmentId: machineA },
      showPendingDivider: true,
      showTrailingDivider: true,
    } as unknown as Item;
    const items = arrangeForkConversationItems(
      [pending, row(onA, { showTrailingDivider: true }), row(working)],
      arrangement({ options: options({ workingOnly: true }) }),
    );
    expect(ids(items)).toEqual(["[machine-a:active]", "on-a", "working"]);
    const dividers = items
      .slice(1)
      .map((item) => "showTrailingDivider" in item && item.showTrailingDivider);
    expect(dividers).toEqual([true, false]);
  });
});

describe("Home filter menus", () => {
  it("reverses the selected sort when it is chosen again, and toggles Working only", () => {
    const patches: Array<Partial<ForkConversationOptions>> = [];
    const groups = forkConversationFilterGroups({
      options: options({ sortOrder: "created_at" }),
      workingCount: 2,
      workingShelfEnabled: true,
      machineSummary: "2 machines · 5 active",
      update: (patch) => patches.push(patch),
    });
    const [status, sort, grouping] = groups;
    expect(status!.items.map((item) => [item.title, item.on])).toEqual([
      ["Show all", true],
      ["Working only (2)", false],
    ]);
    expect(sort!.items.map((item) => [item.title, item.on])).toEqual([
      ["Recent activity · Newest first", false],
      ["Created · Newest first", true],
      ["Cache expiry · Soonest first", false],
      ["Working above main list", false],
    ]);
    expect(grouping!.items.map((item) => item.title)).toEqual([
      "No grouping",
      "By machine · 2 machines · 5 active",
    ]);
    expect(sort!.select("fork-sort:created_at")).toBe(true);
    expect(sort!.select("fork-sort:cache_expiry")).toBe(true);
    expect(status!.select("fork-status:working")).toBe(true);
    expect(grouping!.select("fork-grouping:machine")).toBe(true);
    expect(status!.select("unrelated")).toBe(false);
    expect(patches).toEqual([
      { sortOrder: "created_at_reversed" },
      { sortOrder: "cache_expiry" },
      { workingOnly: true },
      { grouping: "machine" },
    ]);
  });

  it("labels machines with open-thread counts and Slurm time", () => {
    const counts = countOpenThreadsByMachine([
      thread("a"),
      thread("b"),
      thread("c", { settledOverride: "settled" }),
      thread("d", { archivedAt: NOW }),
      thread("e", { environmentId: machineB }),
    ]);
    expect([...counts]).toEqual([
      [machineA, 2],
      [machineB, 1],
    ]);
    expect(machineFilterLabel("Alpha", counts.get(machineA), "3h20m")).toBe("Alpha (2) · 3h20m");
    expect(machineFilterLabel("Gamma", undefined, null)).toBe("Gamma");
  });
});

describe("saved machine order and options", () => {
  it("moves a machine within the saved order and stops at the edges", () => {
    expect(moveMachineInOrder(["a", "b", "c"], ["c"], "a", -1)).toEqual(["a", "c", "b"]);
    expect(moveMachineInOrder(["a", "b", "c"], ["c"], "c", -1)).toBeNull();
    expect(moveMachineInOrder(["a", "b"], [], "b", 1)).toBeNull();
  });

  it("moves a machine relative to the neighbors shown in its shelf", () => {
    expect(moveMachineInOrder(["a", "b", "c"], [], "c", -1, ["a", "c"])).toEqual(["c", "b", "a"]);
  });

  it("round-trips saved options and falls back on damaged files", () => {
    const saved = options({
      sortOrder: "cache_expiry_reversed",
      workingFirst: true,
      machineOrder: ["x"],
    });
    expect(decodeForkConversationOptions(encodeForkConversationOptions(saved))).toEqual(saved);
    expect(decodeForkConversationOptions("{not json")).toEqual(DEFAULT_FORK_CONVERSATION_OPTIONS);
    const damaged = JSON.stringify({ sortOrder: "sideways", machineOrder: [1, "y"] });
    expect(decodeForkConversationOptions(damaged)).toEqual({
      ...DEFAULT_FORK_CONVERSATION_OPTIONS,
      machineOrder: ["y"],
    });
  });
});
