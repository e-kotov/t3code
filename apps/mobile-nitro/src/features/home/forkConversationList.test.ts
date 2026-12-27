import { machineGroupKey } from "@t3tools/client-runtime/state/machine-group-collapse";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import {
  buildThreadListItems,
  buildThreadListRowItems,
  type ThreadListRowItem,
} from "@t3tools/client-runtime/state/thread-list";
import { previewThreads } from "@t3tools/client-runtime/thread-row-preview-threads";
import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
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
  settledShelfPagePolicy,
} from "./forkConversationList.ts";

type Item = ThreadListRowItem<ForkPendingTask>;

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
  return buildThreadListItems({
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
  return buildThreadListRowItems({
    ...layout,
    pendingTasks: [],
    workingShelfExpanded: true,
    settledShelfExpanded: true,
  });
}

const ids = (items: ReadonlyArray<ForkConversationListItem>) =>
  items.map((item) =>
    item.type === "list-thread"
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

  it("keeps the saved order within a named group even when a later row has newer activity", () => {
    const group = { id: "saved", name: "Saved" };
    const first = thread("first", {
      group,
      activeOrderKey: "f",
      activeOrderAt: NOW,
      createdAt: "2026-05-01T00:00:00Z",
      latestUserAuthoredMessageAt: "2026-06-02T10:00:00Z",
    });
    const second = thread("second", {
      group,
      activeOrderKey: "m",
      activeOrderAt: NOW,
      createdAt: "2026-05-02T00:00:00Z",
      latestUserAuthoredMessageAt: "2026-06-02T11:00:00Z",
    });
    const layout = layoutOf([second, first]);
    expect(
      arrangeForkConversationLayout(layout, options(), false, NOW_MS).items.map(
        (row) => row.thread.id,
      ),
    ).toEqual(["first", "second"]);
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

  it("moves each sorted group heading with its actual member rows", () => {
    const alpha = { id: "group-alpha", name: "Alpha" };
    const beta = { id: "group-beta", name: "Beta" };
    const layout = layoutOf([
      thread("alpha-1", { group: alpha, createdAt: "2026-03-01T00:00:00Z" }),
      thread("alpha-2", { group: alpha, createdAt: "2026-03-02T00:00:00Z" }),
      thread("beta-1", { group: beta, createdAt: "2026-05-01T00:00:00Z" }),
      thread("plain", { createdAt: "2026-02-01T00:00:00Z" }),
    ]);
    const sorted = arrangeForkConversationLayout(
      layout,
      options({ sortOrder: "created_at" }),
      false,
      NOW_MS,
    );
    const rows = rowsOf(sorted);
    for (const group of [alpha, beta]) {
      const heading = rows.findIndex(
        (entry) => entry.type === "list-group" && entry.heading.group.id === group.id,
      );
      expect(heading).toBeGreaterThanOrEqual(0);
      expect(rows[heading + 1]).toMatchObject({ type: "list-thread", item: { thread: { group } } });
    }
    const headings = rows.flatMap((entry) =>
      entry.type === "list-group" ? [entry.heading.group.id] : [],
    );
    expect(headings).toEqual([beta.id, alpha.id]);
  });

  it("does not mistake the selected non-first collapsed active member for a pinned group continuation", () => {
    const group = { id: "collapsed-active", name: "Collapsed active" };
    const selected = thread("selected-active", {
      group,
      latestUserAuthoredMessageAt: "2026-05-01T00:00:00Z",
      createdAt: "2026-04-01T00:00:00Z",
    });
    const first = thread("first-active", {
      group,
      latestUserAuthoredMessageAt: "2026-05-02T00:00:00Z",
      createdAt: "2026-05-01T00:00:00Z",
    });
    const newest = thread("newest-active", { createdAt: "2026-05-30T00:00:00Z" });
    const input = {
      threads: [pinned, first, selected, newest],
      environmentId: null,
      searchQuery: "",
      now: NOW,
      workingShelfEnabled: true,
      workingShelfExpanded: true,
      isWorking,
      inboxReturnAt: (item: typeof first) =>
        item.id === first.id
          ? NOW_MS + 2_000
          : item.id === selected.id
            ? NOW_MS + 1_000
            : undefined,
    };
    const expanded = buildThreadListItems(input);
    const nonFirst = expanded.items.filter((item) => item.thread.group?.id === group.id)[1]!.thread;
    const layout = buildThreadListItems({
      ...input,
      toggledGroupKeys: new Set([group.id]),
      selectedThreadKey: `${machineA}:${nonFirst.id}`,
    });
    const original = layout.items.find((item) => item.thread.id === nonFirst.id);
    expect(original?.outline?.heading).toBeNull();
    expect(original?.pinned).toBe(false);
    const arranged = arrangeForkConversationLayout(
      layout,
      options({ sortOrder: "created_at" }),
      false,
      NOW_MS,
    );
    expect(arranged.items.map((row) => row.thread.id)).toEqual(["pinned", newest.id, nonFirst.id]);
    const rows = rowsOf(arranged);
    const headingIndex = rows.findIndex(
      (entry) => entry.type === "list-group" && entry.heading.group.id === group.id,
    );
    expect(rows[headingIndex + 1]).toMatchObject({
      type: "list-thread",
      item: { thread: { id: nonFirst.id } },
    });
  });

  it("keeps a selected unpinned member of a collapsed pinned group in Pinned", () => {
    const group = { id: "collapsed-pinned", name: "Collapsed pinned" };
    const selected = thread("selected-pinned-member", { group, createdAt: "2026-03-01T00:00:00Z" });
    const pin = thread("pin-head", { group, pinnedAt: NOW });
    const active = thread("separate-active", { createdAt: "2026-05-30T00:00:00Z" });
    const layout = buildThreadListItems({
      threads: [pin, selected, active, working],
      environmentId: null,
      searchQuery: "",
      now: NOW,
      workingShelfEnabled: true,
      workingShelfExpanded: true,
      isWorking,
      toggledGroupKeys: new Set([group.id]),
      selectedThreadKey: `${machineA}:${selected.id}`,
    });
    expect(layout.items.find((item) => item.thread.id === selected.id)?.pinned).toBe(false);
    const sorted = arrangeForkConversationLayout(
      layout,
      options({ sortOrder: "created_at" }),
      false,
      NOW_MS,
    );
    expect(sorted.items[0]?.thread.id).toBe(selected.id);
    const rows = arrangeForkConversationItems(
      rowsOf(sorted),
      arrangement({ options: options({ workingFirst: true }) }),
    );
    const heading = rows.findIndex(
      (entry) => entry.type === "list-group" && entry.heading.group.id === group.id,
    );
    const shelf = rows.findIndex((entry) => entry.type === "list-working-shelf");
    expect(rows[heading + 1]).toMatchObject({
      type: "list-thread",
      item: { thread: { id: selected.id } },
    });
    expect(heading + 1).toBeLessThan(shelf);
  });

  it("retains a collapsed working group heading but filters its nonworking members before layout", () => {
    const group = { id: "group-working", name: "Working Group" };
    const filter = options({ workingOnly: true });
    const planned = configureForkProjectFolders(
      [thread("running", { group, remoteWorking: true }), thread("idle", { group })],
      null,
      filter,
      false,
      NOW_MS,
    );
    expect(planned.threads.map((item) => item.id)).toEqual(["running"]);
    const layout = buildThreadListItems({
      ...planned,
      environmentId: null,
      searchQuery: "",
      now: NOW,
      workingShelfEnabled: true,
      workingShelfExpanded: true,
      toggledGroupKeys: new Set([group.id]),
      isWorking,
    });
    const arranged = arrangeForkConversationLayout(layout, filter, false, NOW_MS);
    const heading = rowsOf(arranged).find((entry) => entry.type === "list-group");
    expect(heading).toMatchObject({
      heading: { group, count: 1, threadKeys: [`${machineA}:running`] },
    });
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
      entry.type === "list-thread" ? entry.item.thread.id : entry.type,
    );
    expect(rows).toEqual(["list-working-shelf", "working"]);
  });

  it("stops older-settled paging while Working only hides the shelf, and resumes on Show all", () => {
    const layout = layoutOf([oldest, working, settled]);
    const hidden = arrangeForkConversationLayout(
      layout,
      options({ workingOnly: true }),
      false,
      NOW_MS,
    );
    expect(hidden.listedSettledThreads).toEqual([]);
    expect(settledShelfPagePolicy(options({ workingOnly: true }), false, true, 20)).toEqual({
      expanded: false,
      visibleCount: 0,
    });
    expect(settledShelfPagePolicy(options(), false, true, 20)).toEqual({
      expanded: true,
      visibleCount: 20,
    });
    // Search still uses the upstream visible rows but does not request older pages for matches.
    expect(settledShelfPagePolicy(options({ workingOnly: true }), true, true, 20)).toEqual({
      expanded: true,
      visibleCount: 0,
    });
    expect(settledShelfPagePolicy(options(), false, false, 20)).toEqual({
      expanded: false,
      visibleCount: 0,
    });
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
    const layout = buildThreadListItems({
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
    const layout = buildThreadListItems({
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

const row = (shell: EnvironmentThreadShell, extra: RowExtra = {}): Item => ({
  type: "list-thread",
  key: `list-thread:${shell.environmentId}:${shell.id}`,
  item: {
    thread: shell,
    variant: "card",
    snoozed: false,
    pinned: shell.pinnedAt !== null,
    wokeAt: null,
    isLast: false,
  },
  timeLabel: "",
  snoozeWakeLabelText: undefined,
  hasQueuedMessages: false,
  showTrailingDivider: false,
  reorderSupported: true,
  canMoveUp: true,
  canMoveDown: true,
  ...extra,
});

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
    type: "list-working-shelf",
    key: "list-working-shelf",
    count: 1,
    expanded: true,
    disabled: false,
  } as const;

  it("leads with one machine header per machine when not grouping", () => {
    const items = arrangeForkConversationItems([row(onA), row(onB)], arrangement());
    expect(ids(items)).toEqual(["[machine-a:active]", "[machine-b:active]", "on-a", "on-b"]);
    expect(items.find((item) => item.type === "list-thread")).toMatchObject({ canMoveUp: true });
  });

  it("keeps pinned rows movable under a sort and locks the sorted rows", () => {
    const items = arrangeForkConversationItems(
      [row(pinned), row(onA)],
      arrangement({ options: options({ sortOrder: "created_at" }) }),
    );
    expect(items.filter((item) => item.type === "list-thread")).toMatchObject([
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
      "list-working-shelf",
      "[machine-a:working]",
      "working",
    ]);
    expect(items.filter((item) => item.type === "list-thread")).toMatchObject([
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
      "list-working-shelf",
      "[machine-a:working]",
      "working",
      "fork-working-divider",
      "[machine-a:active]",
      "on-a",
    ]);
  });

  it("keeps pinned groups before Working-first and cross-machine active groups intact", () => {
    const pinGroup = { id: "group-pinned", name: "Pinned" };
    const workGroup = { id: "group-work", name: "Working" };
    const layout = layoutOf([
      thread("p1", { group: pinGroup, pinnedAt: NOW }),
      thread("p2", { group: pinGroup, pinnedAt: NOW }),
      thread("main"),
      thread("solo-working", { remoteWorking: true }),
      thread("w1", { group: workGroup, remoteWorking: true }),
      thread("w2", { group: workGroup, remoteWorking: true, environmentId: machineB }),
    ]);
    const rows = rowsOf(layout);
    for (const grouping of ["none", "machine"] as const) {
      const items = arrangeForkConversationItems(
        rows,
        arrangement({ options: options({ grouping, workingFirst: true }) }),
      );
      const heading = (id: string) =>
        items.findIndex((entry) => entry.type === "list-group" && entry.heading.group.id === id);
      const threadIndex = (id: string) =>
        items.findIndex((entry) => entry.type === "list-thread" && entry.item.thread.id === id);
      const shelf = items.findIndex((entry) => entry.type === "list-working-shelf");
      expect(heading(pinGroup.id)).toBeGreaterThanOrEqual(0);
      expect(threadIndex("p1")).toBeLessThan(shelf);
      expect(threadIndex("p2")).toBeLessThan(shelf);
      // Upstream intentionally keeps group members in Main even while they work.
      // Moving the Working shelf must preserve that rule and the pinned prefix.
      expect(shelf).toBeLessThan(threadIndex("solo-working"));
      expect(threadIndex("solo-working")).toBeLessThan(heading(workGroup.id));
      expect(threadIndex("solo-working")).toBeLessThan(threadIndex("main"));
      for (const id of ["w1", "w2"]) {
        expect(threadIndex(id)).toBeGreaterThan(heading(workGroup.id));
      }
      // A group on multiple machines stays one contiguous heading + member run.
      expect(
        items
          .slice(heading(workGroup.id) + 1, heading(workGroup.id) + 3)
          .map((entry) => entry.type),
      ).toEqual(["list-thread", "list-thread"]);
    }
  });

  it("drops pending tasks under Working only and recomputes row dividers", () => {
    const pending: Item = {
      type: "list-pending",
      key: "list-pending:task",
      pendingTask: { environmentId: machineA, key: "task" },
      showPendingDivider: true,
      showTrailingDivider: true,
    };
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
