import { machineGroupKey } from "@t3tools/client-runtime/state/machine-group-collapse";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { makeThreadShellFixture } from "../../test-fixtures";
import { arrangeWorkingSidebarList, hasWorkingDivider } from "./workingSidebarList";
import { compareMachineOrder, moveMachineInOrder } from "./conversationListOrder";
import {
  arrangeMobileConversationList,
  groupThreadListV2ItemsByMachine,
} from "./machineGroupedThreadList";
import {
  buildThreadListItems,
  buildThreadListRowItems,
  threadListRowsAreEqual,
  type ThreadListRowItem,
} from "./threadList";

const NOW = "2026-06-02T12:00:00.000Z";
const environmentId = EnvironmentId.make("environment-1");

function makeThread(
  input: Partial<EnvironmentThreadShell> & Pick<EnvironmentThreadShell, "id" | "title">,
): EnvironmentThreadShell {
  return makeThreadShellFixture({ environmentId, ...input });
}

function hotCache(updatedAt: string, ttlMs: number): EnvironmentThreadShell["cacheHud"] {
  return {
    driver: "claudeAgent",
    basis: "reported",
    ttlMs,
    usage: { usedTokens: 10, cachedInputTokens: 10, updatedAt },
  } as unknown as EnvironmentThreadShell["cacheHud"];
}

const row = (machine: string, key: string) =>
  ({
    type: "list-thread",
    key,
    item: { thread: { environmentId: machine } },
  }) as unknown as ThreadListRowItem;

const keyOf = (item: { readonly type: string; readonly key: string }) =>
  "environmentId" in item && item.type === "v2-machine-header"
    ? `[${String(item.environmentId)}]`
    : item.key;

describe("conversation sort in buildThreadListItems", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(NOW));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const threads = [
    makeThread({
      id: ThreadId.make("pinned-later"),
      title: "Pinned later",
      pinnedAt: NOW,
      pinOrderKey: "t",
      createdAt: "2026-06-02T00:00:00.000Z",
      cacheHud: hotCache("2026-06-02T11:59:00.000Z", 60_000 * 10),
    }),
    makeThread({
      id: ThreadId.make("pinned-first"),
      title: "Pinned first",
      pinnedAt: NOW,
      pinOrderKey: "f",
      createdAt: "2026-05-01T00:00:00.000Z",
    }),
    // Saved order f, m, t; created_at m, f, t; recent activity t, f, m.
    makeThread({
      id: ThreadId.make("active-f"),
      title: "Active f",
      activeOrderKey: "f",
      createdAt: "2026-05-01T00:00:00.000Z",
      latestUserMessageAt: "2026-06-02T10:00:00.000Z",
    }),
    makeThread({
      id: ThreadId.make("active-m"),
      title: "Active m",
      activeOrderKey: "m",
      createdAt: "2026-06-01T00:00:00.000Z",
      latestUserMessageAt: "2026-06-02T09:00:00.000Z",
      cacheHud: hotCache("2026-06-02T11:58:00.000Z", 60_000 * 5),
    }),
    makeThread({
      id: ThreadId.make("active-t"),
      title: "Active t",
      activeOrderKey: "t",
      createdAt: "2026-04-01T00:00:00.000Z",
      latestUserMessageAt: "2026-06-02T11:00:00.000Z",
    }),
    makeThread({
      id: ThreadId.make("snoozed-late"),
      title: "Snoozed late",
      createdAt: "2026-06-02T00:00:00.000Z",
      snoozedUntil: "2026-06-04T09:00:00.000Z",
      snoozedAt: NOW,
    }),
    makeThread({
      id: ThreadId.make("snoozed-soon"),
      title: "Snoozed soon",
      createdAt: "2026-05-01T00:00:00.000Z",
      snoozedUntil: "2026-06-03T09:00:00.000Z",
      snoozedAt: NOW,
    }),
  ];
  const ids = (input: Partial<Parameters<typeof buildThreadListItems>[0]> = {}) =>
    buildThreadListItems({
      threads,
      environmentId: null,
      searchQuery: "",
      now: NOW,
      snoozedShelfExpanded: true,
      ...input,
    }).items.map((item) => String(item.thread.id));

  const pinned = ["pinned-first", "pinned-later"];
  const snoozed = ["snoozed-soon", "snoozed-late"];

  it("keeps the saved active order when no conversation sort is selected", () => {
    expect(ids()).toEqual([...pinned, "active-f", "active-m", "active-t", ...snoozed]);
  });

  it("re-sorts only the active shelf and keeps pinned and snoozed order", () => {
    expect(ids({ conversationSortOrder: "created_at" })).toEqual([
      ...pinned,
      "active-m",
      "active-f",
      "active-t",
      ...snoozed,
    ]);
    expect(ids({ conversationSortOrder: "updated_at" })).toEqual([
      ...pinned,
      "active-t",
      "active-f",
      "active-m",
      ...snoozed,
    ]);
  });

  it("preserves the server's named group order in Recent activity, including after a new message", () => {
    const alpha = { id: "group-alpha", name: "Alpha" };
    const beta = { id: "group-beta", name: "Beta" };
    const make = (id: string, key: string, group: typeof alpha | null, hour: string) =>
      makeThread({
        id: ThreadId.make(id),
        title: id,
        modelSelection: { instanceId: ProviderInstanceId.make("codex"), model: "test-model" },
        createdAt: "2026-05-01T00:00:00Z",
        activeOrderKey: key,
        activeOrderAt: NOW,
        group,
        latestUserAuthoredMessageAt: `2026-06-02T${hour}:00:00Z`,
        latestUserMessageAt: `2026-06-02T${hour}:00:00Z`,
      });
    const grouped = [
      make("beta-2", "n", beta, "09"),
      make("alpha-2", "g", alpha, "11"),
      make("plain", "e", null, "07"),
      make("beta-1", "m", beta, "08"),
      make("alpha-1", "f", alpha, "10"),
    ];
    const build = (
      conversationSortOrder: Parameters<typeof buildThreadListItems>[0]["conversationSortOrder"],
      rows = grouped,
      conversationGrouping: Parameters<
        typeof buildThreadListItems
      >[0]["conversationGrouping"] = "none",
    ) =>
      buildThreadListItems({
        threads: rows,
        conversationSortOrder,
        conversationGrouping,
        environmentId: null,
        searchQuery: "",
        now: NOW,
      });
    const order = (layout: ReturnType<typeof build>) => layout.items.map((row) => row.thread.id);
    const canonical = build(undefined);
    expect(order(canonical)).toEqual(["alpha-1", "alpha-2", "beta-1", "beta-2", "plain"]);
    const recent = build("updated_at");
    expect(order(recent)).toEqual(order(canonical));
    expect(recent.groupHeadings).toEqual(canonical.groupHeadings);
    expect(order(build("updated_at", grouped, "machine"))).toEqual(order(canonical));
    expect(order(build("updated_at", grouped, "project"))).toEqual([
      "alpha-2",
      "alpha-1",
      "beta-2",
      "beta-1",
      "plain",
    ]);
    const newActivity = grouped.map((row) =>
      row.id === "beta-2"
        ? { ...row, latestUserAuthoredMessageAt: NOW, latestUserMessageAt: NOW }
        : row,
    );
    expect(order(build("updated_at", newActivity))).toEqual(order(canonical));
    expect(order(build("updated_at_reversed"))).toEqual([
      "plain",
      "beta-1",
      "beta-2",
      "alpha-1",
      "alpha-2",
    ]);
  });

  it("leads the active shelf with a hot cache until it expires", () => {
    // The pinned row's hotter cache does not lift it out of pin order.
    expect(ids({ conversationSortOrder: "cache_expiry" })).toEqual([
      ...pinned,
      "active-m",
      "active-t",
      "active-f",
      ...snoozed,
    ]);
    vi.setSystemTime(new Date("2026-06-02T12:04:00.000Z"));
    expect(ids({ conversationSortOrder: "cache_expiry" })).toEqual([
      ...pinned,
      "active-t",
      "active-f",
      "active-m",
      ...snoozed,
    ]);
  });

  it("applies the selected sort to expanded Working rows", () => {
    const running = {
      status: "running" as const,
      activeRunId: null,
      providerInstanceId: ProviderInstanceId.make("codex"),
      providerName: "Codex",
      lastError: null,
      updatedAt: NOW,
    };
    const working = [
      makeThread({
        id: ThreadId.make("working-old"),
        title: "Working old",
        runtime: running,
        createdAt: "2026-05-01T00:00:00.000Z",
        latestUserMessageAt: "2026-06-02T11:00:00.000Z",
      }),
      makeThread({
        id: ThreadId.make("working-new"),
        title: "Working new",
        runtime: running,
        createdAt: "2026-06-01T00:00:00.000Z",
        latestUserMessageAt: "2026-06-02T10:00:00.000Z",
      }),
    ];
    const build = (input: Partial<Parameters<typeof buildThreadListItems>[0]>) =>
      buildThreadListItems({
        threads: working,
        environmentId: null,
        searchQuery: "",
        now: NOW,
        workingShelfEnabled: true,
        workingShelfExpanded: true,
        ...input,
      }).items.map((item) => String(item.thread.id));
    expect(build({ conversationSortOrder: "created_at" })).toEqual(["working-new", "working-old"]);
    expect(build({ conversationSortOrder: "updated_at" })).toEqual(["working-old", "working-new"]);
  });
});

describe("machine group order", () => {
  it("puts saved machines first in saved order and the rest alphabetically", () => {
    expect(["zeta", "mac", "alpha", "gwdg"].sort(compareMachineOrder(["mac", "gwdg"]))).toEqual([
      "mac",
      "gwdg",
      "alpha",
      "zeta",
    ]);
  });

  it("moves a machine group and stops at either edge", () => {
    const machines = ["gwdg", "mac", "alpha", "mac"];
    expect(moveMachineInOrder(machines, ["mac", "gwdg"], "gwdg", -1)).toEqual([
      "gwdg",
      "mac",
      "alpha",
    ]);
    expect(moveMachineInOrder(machines, [], "alpha", 1)).toEqual(["gwdg", "alpha", "mac"]);
    expect(moveMachineInOrder(machines, ["mac", "gwdg"], "mac", -1)).toBeNull();
    expect(moveMachineInOrder(machines, ["mac", "gwdg"], "alpha", 1)).toBeNull();
    expect(moveMachineInOrder(machines, [], "unknown", 1)).toBeNull();
  });
});

describe("groupThreadListV2ItemsByMachine", () => {
  const labels = new Map([
    ["machine-a", "A"],
    ["machine-b", "B"],
  ]);

  it("uses the persisted order and exposes move positions on machine headers", () => {
    const grouped = groupThreadListV2ItemsByMachine(
      [row("machine-b", "b1"), row("machine-a", "a1"), row("machine-b", "b2")],
      labels,
      ["machine-b", "machine-a"],
    );
    expect(grouped.map(keyOf)).toEqual(["[machine-b]", "b1", "b2", "[machine-a]", "a1"]);
    expect(
      grouped.flatMap((item) =>
        item.type === "v2-machine-header" ? [[item.position, item.count, item.label]] : [],
      ),
    ).toEqual([
      [0, 2, "B"],
      [1, 2, "A"],
    ]);
  });

  it("groups each run of rows separately and leaves shelves and trailing rows in place", () => {
    const shelf = {
      type: "list-settled-shelf",
      key: "list-settled-shelf",
      count: 2,
      expanded: true,
      disabled: false,
    } as const;
    const showMore = { type: "list-show-more", key: "list-show-more", hiddenCount: 3 } as const;
    const grouped = groupThreadListV2ItemsByMachine(
      [
        row("machine-a", "a1"),
        row("machine-b", "b1"),
        row("machine-a", "a2"),
        shelf,
        row("machine-b", "b3"),
        row("machine-a", "a3"),
        showMore,
      ],
      labels,
    );
    expect(grouped.map(keyOf)).toEqual([
      "[machine-a]",
      "a1",
      "a2",
      "[machine-b]",
      "b1",
      "list-settled-shelf",
      "[machine-a]",
      "a3",
      "[machine-b]",
      "b3",
      "list-show-more",
    ]);
    expect(new Set(grouped.map((item) => item.key)).size).toBe(grouped.length);
  });

  it("keeps a single-machine group header reachable", () => {
    const rows = [row("machine-a", "a1"), row("machine-a", "a2")];
    const grouped = groupThreadListV2ItemsByMachine(rows, labels);
    expect(grouped.map(keyOf)).toEqual(["[machine-a]", "a1", "a2"]);
    expect(grouped).not.toBe(rows);
  });
});

describe("arrangeMobileConversationList", () => {
  const environments = [
    { environmentId: "machine-a", label: "A" },
    { environmentId: "machine-b", label: "B" },
  ];
  const machineKinds = new Map([
    ["machine-a", "server"],
    ["machine-b", "mac-studio"],
  ] as const);
  const rows = [row("machine-a", "a1"), row("machine-b", "b1"), row("machine-a", "a2")];

  it("summarizes each machine above an ungrouped list without reordering it", () => {
    const arranged = arrangeMobileConversationList(rows, {
      grouping: "none",
      environments,
      machineKinds,
      machineOrder: ["machine-b"],
    });
    expect(arranged.map(keyOf)).toEqual(["[machine-b]", "[machine-a]", "a1", "b1", "a2"]);
  });

  it("shows one machine header for a single-machine grouped list", () => {
    const single = [row("machine-a", "a1"), row("machine-a", "a2")];
    const arranged = arrangeMobileConversationList(single, {
      grouping: "machine",
      environments,
      machineKinds,
      machineOrder: [],
    });
    expect(arranged.map(keyOf)).toEqual(["[machine-a]", "a1", "a2"]);
    expect(arranged[0]).toMatchObject({ label: "A", machineKind: "server", position: 0, count: 1 });
  });

  it("folds only the selected machine and restores its rows in their original order", () => {
    const options = {
      grouping: "machine",
      environments,
      machineKinds,
      machineOrder: ["machine-b"],
    } as const;
    const folded = arrangeMobileConversationList(rows, {
      ...options,
      collapsedMachineGroups: [machineGroupKey("machine-a")],
    });
    expect(folded.map(keyOf)).toEqual(["[machine-b]", "b1", "[machine-a]"]);
    expect(folded.at(-1)).toMatchObject({ collapsible: true, position: 1, count: 2 });
    expect(arrangeMobileConversationList(rows, options).map(keyOf)).toEqual([
      "[machine-b]",
      "b1",
      "[machine-a]",
      "a1",
      "a2",
    ]);
  });

  it("keeps a single folded machine reachable and preserves shelf and pending rows", () => {
    const shelf = { type: "v2-active-shelf", key: "active" } as const;
    const pending = {
      type: "list-pending",
      key: "pending",
      pendingTask: { environmentId: "machine-a" },
    } as const;
    const input = [row("machine-a", "pin"), shelf, pending, row("machine-a", "a1")];
    const folded = arrangeMobileConversationList(input, {
      grouping: "machine",
      environments,
      machineKinds,
      machineOrder: [],
      collapsedMachineGroups: [machineGroupKey("machine-a")],
    });
    expect(folded.map(keyOf)).toEqual(["[machine-a]", "active", "pending", "[machine-a]"]);
    expect(folded[0]).toMatchObject({ collapsible: true });
  });

  it("folds each shelf independently with one machine and keeps pinned metadata", () => {
    const pinned = row("machine-a", "p1");
    if (pinned.type !== "list-thread") throw new Error("Expected thread row");
    const input = [
      { ...pinned, item: { ...pinned.item, pinned: true } },
      row("machine-a", "a1"),
      { type: "list-working-shelf", key: "working" },
      row("machine-a", "w1"),
      { type: "list-snoozed-shelf", key: "snoozed" },
      row("machine-a", "s1"),
      { type: "list-settled-shelf", key: "settled" },
      row("machine-a", "z1"),
    ];
    for (const grouping of ["machine", "both"] as const) {
      for (const [section, hidden] of [
        ["pinned", "p1"],
        ["active", "a1"],
        ["working", "w1"],
        ["snoozed", "s1"],
        ["settled", "z1"],
      ] as const) {
        const arranged = arrangeMobileConversationList(input, {
          grouping,
          environments,
          machineKinds,
          machineOrder: [],
          collapsedMachineGroups: [machineGroupKey("machine-a", section)],
        });
        expect(arranged.filter((item) => item.type === "list-thread").map(keyOf)).toEqual(
          ["p1", "a1", "w1", "s1", "z1"].filter((key) => key !== hidden),
        );
        expect(
          arranged.flatMap((item) =>
            item.type === "v2-machine-header" && "section" in item ? [item.section] : [],
          ),
        ).toEqual(["pinned", "active", "working", "snoozed", "settled"]);
      }
    }
  });

  it("shows ungrouped conversations even if their machine was folded", () => {
    const arranged = arrangeMobileConversationList(rows, {
      grouping: "none",
      environments,
      machineKinds,
      machineOrder: [],
      collapsedMachineGroups: [machineGroupKey("machine-a"), machineGroupKey("machine-b")],
    });
    expect(arranged.map(keyOf)).toEqual(["[machine-a]", "[machine-b]", "a1", "b1", "a2"]);
    expect(arranged[0]).toMatchObject({ collapsible: false });
  });

  it("sections a multi-machine list once, with a trailing row kept last", () => {
    const showMore = { type: "list-show-more", key: "list-show-more", hiddenCount: 1 } as const;
    const input = [...rows, showMore];
    const arranged = arrangeMobileConversationList(input, {
      grouping: "machine",
      environments,
      machineKinds,
      machineOrder: [],
    });
    expect(arranged.map(keyOf)).toEqual([
      "[machine-a]",
      "a1",
      "a2",
      "[machine-b]",
      "b1",
      "list-show-more",
    ]);
    expect(arranged).not.toBe(input);
  });
});

describe("machine header list equality", () => {
  const header = {
    type: "v2-machine-header",
    key: "v2-machine:0:machine-a",
    label: "A",
    environmentId: "machine-a",
    position: 0,
    count: 2,
    machineKind: "server",
  } as const;

  it("treats a rebuilt identical header as unchanged and a moved one as changed", () => {
    expect(threadListRowsAreEqual({ ...header }, header)).toBe(true);
    expect(threadListRowsAreEqual({ ...header, position: 1 }, header)).toBe(false);
    expect(threadListRowsAreEqual({ ...header, section: "pinned" }, header)).toBe(false);
    expect(threadListRowsAreEqual({ ...header, label: "Renamed" }, header)).toBe(false);
    expect(threadListRowsAreEqual(row("machine-a", header.key), header)).toBe(false);
  });
});

it("moves the Working section after pending and pinned rows before applying machine order", () => {
  const threadRow = (machine: string, key: string, pinned = false) =>
    ({
      ...row(machine, key),
      type: "list-thread" as const,
      item: { thread: { environmentId: machine, id: key }, pinned },
    }) as unknown as ThreadListRowItem;
  const pending = {
    type: "list-pending",
    key: "pending",
    pendingTask: { environmentId: "machine-a" },
  } as unknown as ThreadListRowItem;
  const working = {
    type: "list-working-shelf",
    key: "list-working-shelf",
    count: 2,
    expanded: true,
    disabled: false,
  } as const;
  const settled = {
    type: "list-settled-shelf",
    key: "list-settled-shelf",
    count: 1,
    expanded: false,
    disabled: false,
  } as const;
  const input = [
    pending,
    threadRow("machine-a", "pin-a", true),
    threadRow("machine-b", "pin-b", true),
    threadRow("machine-b", "main-b"),
    threadRow("machine-a", "main-a"),
    working,
    threadRow("machine-a", "working-a"),
    threadRow("machine-b", "working-b"),
    settled,
  ];
  expect(arrangeWorkingSidebarList(input, false)).toBe(input);
  const reordered = arrangeWorkingSidebarList(input, true);
  expect(reordered.map(keyOf)).toEqual([
    "pending",
    "pin-a",
    "pin-b",
    "list-working-shelf",
    "working-a",
    "working-b",
    "main-b",
    "main-a",
    "list-settled-shelf",
  ]);
  const dividerRow = reordered.find((item) => item.key === "main-b");
  expect(dividerRow?.type === "list-thread" && hasWorkingDivider(dividerRow)).toBe(true);
  const grouped = arrangeMobileConversationList(reordered, {
    grouping: "machine",
    environments: [
      { environmentId: "machine-a", label: "A" },
      { environmentId: "machine-b", label: "B" },
    ],
    machineKinds: new Map(),
    machineOrder: ["machine-b", "machine-a"],
  });
  expect(grouped.map(keyOf)).toEqual([
    "pending",
    "[machine-b]",
    "pin-b",
    "[machine-a]",
    "pin-a",
    "list-working-shelf",
    "[machine-b]",
    "working-b",
    "[machine-a]",
    "working-a",
    "[machine-b]",
    "main-b:after-working",
    "[machine-a]",
    "main-a",
    "list-settled-shelf",
  ]);
  const reorderedMachines = (collapsedMachineGroups: string[] = []) =>
    arrangeMobileConversationList(reordered, {
      grouping: "machine",
      environments: [
        { environmentId: "machine-a", label: "A" },
        { environmentId: "machine-b", label: "B" },
      ],
      machineKinds: new Map(),
      machineOrder: ["machine-a", "machine-b"],
      collapsedMachineGroups,
    });
  const mainDividers = (items: ReturnType<typeof reorderedMachines>) =>
    items.filter((item) => item.type === "list-thread" && hasWorkingDivider(item)).map(keyOf);
  expect(mainDividers(reorderedMachines())).toEqual(["main-a:after-working"]);
  expect(mainDividers(reorderedMachines([machineGroupKey("machine-a", "active")]))).toEqual([
    "main-b:after-working",
  ]);
  expect(
    grouped.flatMap((item) => (item.type === "v2-machine-header" ? [item.section] : [])),
  ).toEqual(["pinned", "pinned", "working", "working", "active", "active"]);
  const threadKeys = (items: ReturnType<typeof reorderedMachines>) =>
    items.filter((item) => item.type === "list-thread").map(keyOf);
  expect(threadKeys(reorderedMachines([machineGroupKey("machine-a", "active")]))).toEqual([
    "pin-a",
    "pin-b",
    "working-a",
    "working-b",
    "main-b:after-working",
  ]);
  expect(threadKeys(reorderedMachines([machineGroupKey("machine-a", "working")]))).toEqual([
    "pin-a",
    "pin-b",
    "working-b",
    "main-a:after-working",
    "main-b",
  ]);
  expect(threadKeys(reorderedMachines([machineGroupKey("machine-a", "pinned")]))).toEqual([
    "pin-b",
    "working-a",
    "working-b",
    "main-a:after-working",
    "main-b",
  ]);
});

describe("upstream thread groups with fork machine and project views", () => {
  const environments = [
    { environmentId: "machine-a", label: "A" },
    { environmentId: "machine-b", label: "B" },
  ];
  const options = {
    environments,
    machineKinds: new Map(),
    machineOrder: ["machine-b", "machine-a"],
  };
  const shared = { id: "shared-group", name: "Shared" };
  const local = { id: "local-group", name: "Local" };
  const thread = (machine: string, id: string, order: string, group?: typeof shared) =>
    makeThread({
      environmentId: EnvironmentId.make(machine),
      id: ThreadId.make(id),
      title: id,
      activeOrderKey: order,
      modelSelection: { instanceId: ProviderInstanceId.make("codex"), model: "test-model" },
      ...(group ? { group } : {}),
    });
  const a1 = thread("machine-a", "a1", "a", local);
  const a2 = thread("machine-a", "a2", "z", local);
  const aShared = thread("machine-a", "a-shared", "d", shared);
  const bShared = thread("machine-b", "b-shared", "f", shared);
  const b1 = thread("machine-b", "b1", "c");
  const items = (grouping: "machine" | "project", toggledGroupKeys = new Set<string>()) => {
    const layout = buildThreadListItems({
      threads: [a1, b1, aShared, bShared, a2],
      environmentId: null,
      searchQuery: "",
      now: NOW,
      conversationGrouping: grouping,
      toggledGroupKeys,
    });
    return buildThreadListRowItems({
      items: layout.items,
      pendingTasks: [],
      groupHeadings: layout.groupHeadings,
    });
  };
  const block = (
    rows: ReadonlyArray<{ readonly type: string; readonly key: string }>,
    name: string,
    count: number,
  ) => {
    const at = rows.findIndex((row) => row.type === "list-group" && row.key.endsWith(name));
    expect(at).toBeGreaterThanOrEqual(0);
    return rows.slice(at, at + count).map(keyOf);
  };

  it("nests a single-machine group and keeps a cross-machine group together", () => {
    const rows = arrangeMobileConversationList(items("machine"), {
      ...options,
      grouping: "machine",
    });
    expect(block(rows, "local-group", 3)).toEqual([
      "list-group:active:local-group",
      "list-thread:machine-a:a1",
      "list-thread:machine-a:a2",
    ]);
    expect(block(rows, "shared-group", 3)).toEqual([
      "list-group:active:shared-group",
      "list-thread:machine-a:a-shared",
      "list-thread:machine-b:b-shared",
    ]);
    const localHead = rows.findIndex((row) => row.key === "list-group:active:local-group");
    expect(keyOf(rows[localHead - 1]!)).toBe("[machine-a]");
  });

  it("hides nested group headings only with their collapsed machine", () => {
    const rows = arrangeMobileConversationList(items("machine"), {
      ...options,
      grouping: "machine",
      collapsedMachineGroups: [machineGroupKey("machine-a")],
    });
    expect(rows.map(keyOf)).not.toContain("list-group:active:local-group");
    expect(rows.map(keyOf)).not.toContain("list-thread:machine-a:a1");
    expect(block(rows, "shared-group", 3)).toEqual([
      "list-group:active:shared-group",
      "list-thread:machine-a:a-shared",
      "list-thread:machine-b:b-shared",
    ]);
  });

  it("shows cross-machine group summaries without a no-op machine collapse action", () => {
    const rows = arrangeMobileConversationList(
      items("machine").filter((row) => row.key.includes("shared")),
      { ...options, grouping: "machine" },
    );
    expect(
      rows.filter((item) => item.type === "v2-machine-header").map((item) => item.collapsible),
    ).toEqual([false, false]);
    expect(block(rows, "shared-group", 3)).toEqual([
      "list-group:active:shared-group",
      "list-thread:machine-a:a-shared",
      "list-thread:machine-b:b-shared",
    ]);
  });

  it("keeps group collapse in the project-sorted view", () => {
    const rows = arrangeMobileConversationList(items("project", new Set(["local-group"])), {
      ...options,
      grouping: "project",
    });
    expect(rows.map(keyOf)).toContain("list-group:active:local-group");
    expect(rows.map(keyOf)).not.toContain("list-thread:machine-a:a1");
    expect(rows.map(keyOf)).not.toContain("list-thread:machine-a:a2");
  });
});
