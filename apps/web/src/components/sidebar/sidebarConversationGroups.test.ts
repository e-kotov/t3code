import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { resolveListedAncestorThreadRef } from "@t3tools/client-runtime/state/threads";
import { machineGroupKey } from "@t3tools/client-runtime/state/machine-group-collapse";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { describe, expect, it } from "vite-plus/test";

import {
  resolveSidebarDropTarget,
  planSidebarThreadDrop,
  sidebarListItemId,
  type SidebarListItem,
  type SidebarSection,
} from "../Sidebar.logic";
import {
  resolveForkSidebarDropTarget,
  restoreFoldedGroupHeadings,
} from "./sidebarConversationIntegration";
import { makeThreadFixture } from "../../test-fixtures";
import {
  withConversationSort,
  visibleSidebarKeys,
  groupSidebarRowsByMachine,
  moveMachineGroup,
  type SidebarConversationView,
} from "./sidebarConversationGroups";

const local = EnvironmentId.make("env-local");
const alpha = EnvironmentId.make("env-alpha");
const zulu = EnvironmentId.make("env-zulu");

const view = (overrides: Partial<SidebarConversationView> = {}): SidebarConversationView => ({
  sortOrder: "updated_at",
  grouping: "both",
  machineOrder: [],
  primaryEnvironmentId: local,
  ...overrides,
});

const thread = (id: string, environmentId: EnvironmentId) => ({
  id: ThreadId.make(id),
  environmentId,
});
const rowsOf = (
  list: readonly { readonly id: string }[],
  section: SidebarSection,
): SidebarListItem[] => list.map((item) => ({ kind: "thread", key: item.id, section }));
const layout = (items: readonly SidebarListItem[]) =>
  items.map((item) => {
    if (item.kind === "thread") return item.key;
    if (item.kind === "group") return `[group:${item.group}]`;
    if (item.marker === "project-header") {
      return `[project:${item.environmentId}:${item.projectKey}:${item.groupCount}]`;
    }
    return `[${item.environmentId}:${item.groupPosition}/${item.groupCount}]`;
  });

describe("groupSidebarRowsByMachine", () => {
  const threads = [
    thread("z1", zulu),
    thread("l1", local),
    thread("a1", alpha),
    thread("l2", local),
  ];

  it("leaves rows untouched without machine grouping", () => {
    expect(
      layout(groupSidebarRowsByMachine(threads, "active", view({ grouping: "none" }), rowsOf)),
    ).toEqual(["z1", "l1", "a1", "l2"]);
  });

  it("folds each shelf independently while retaining headers and the saved machine order", () => {
    const folded = view({
      machineOrder: [alpha, local, zulu],
      collapsedMachineGroups: [machineGroupKey(local, "pinned")],
    });
    for (const section of ["pinned", "active", "working", "snoozed", "settled"] as const) {
      expect(layout(groupSidebarRowsByMachine(threads, section, folded, rowsOf))).toEqual([
        "[env-alpha:0/3]",
        "a1",
        "[env-local:1/3]",
        ...(section === "pinned" ? [] : ["l1", "l2"]),
        "[env-zulu:2/3]",
        "z1",
      ]);
    }
    expect(
      layout(
        groupSidebarRowsByMachine(
          threads,
          "active",
          {
            ...folded,
            collapsedMachineGroups: [],
          },
          rowsOf,
        ),
      ),
    ).toEqual(["[env-alpha:0/3]", "a1", "[env-local:1/3]", "l1", "l2", "[env-zulu:2/3]", "z1"]);
  });

  it("keeps the expand control reachable when a folded machine is the only remaining machine", () => {
    expect(
      layout(
        groupSidebarRowsByMachine(
          [thread("a1", alpha)],
          "active",
          view({
            collapsedMachineGroups: [machineGroupKey(alpha)],
          }),
          rowsOf,
        ),
      ),
    ).toEqual(["[env-alpha:0/1]"]);
  });

  it("keeps the open conversation visible in a folded machine without exposing its other rows", () => {
    const selected = {
      ...view({ collapsedMachineGroups: [machineGroupKey(local)] }),
      selectedThreadKey: "env-local:l2",
    };
    expect(layout(groupSidebarRowsByMachine(threads, "active", selected, rowsOf))).toEqual([
      "[env-local:0/3]",
      "l2",
      "[env-alpha:1/3]",
      "a1",
      "[env-zulu:2/3]",
      "z1",
    ]);
  });

  it("retains an open subagent's resolved ancestor row when its machine is folded", () => {
    const root = makeThreadFixture({ id: ThreadId.make("root"), environmentId: alpha });
    const child = makeThreadFixture({
      id: ThreadId.make("child"),
      environmentId: alpha,
      lineage: { rootThreadId: root.id, parentThreadId: root.id, relationshipToParent: "subagent" },
    });
    const hidden = makeThreadFixture({ id: ThreadId.make("hidden"), environmentId: alpha });
    const rowId = resolveListedAncestorThreadRef(scopeThreadRef(alpha, child.id), [
      root,
      child,
      hidden,
    ]).threadId;
    const selected = {
      ...view({ collapsedMachineGroups: [machineGroupKey(alpha)] }),
      selectedThreadKey: `${alpha}:${rowId}`,
    };
    expect(layout(groupSidebarRowsByMachine([root, hidden], "active", selected, rowsOf))).toEqual([
      "[env-alpha:0/1]",
      "[project:env-alpha:project-test:1]",
      "root",
    ]);
    expect(
      visibleSidebarKeys(
        [root, hidden],
        new Map([
          [`${alpha}:root`, "active"],
          [`${alpha}:hidden`, "active"],
        ]),
        selected,
      ),
    ).toEqual([`${alpha}:root`]);
  });

  it("ignores folded machines when grouping is turned off", () => {
    expect(
      layout(
        groupSidebarRowsByMachine(
          threads,
          "active",
          view({
            grouping: "none",
            collapsedMachineGroups: [
              machineGroupKey(local),
              machineGroupKey(alpha),
              machineGroupKey(zulu),
            ],
          }),
          rowsOf,
        ),
      ),
    ).toEqual(["z1", "l1", "a1", "l2"]);
  });

  it("puts the primary machine first, then the rest alphabetically, keeping row order", () => {
    expect(layout(groupSidebarRowsByMachine(threads, "active", view(), rowsOf))).toEqual([
      "[env-local:0/3]",
      "l1",
      "l2",
      "[env-alpha:1/3]",
      "a1",
      "[env-zulu:2/3]",
      "z1",
    ]);
  });

  it("follows the saved order and places unsaved machines after it", () => {
    expect(
      layout(groupSidebarRowsByMachine(threads, "active", view({ machineOrder: [zulu] }), rowsOf)),
    ).toEqual(["[env-zulu:0/3]", "z1", "[env-local:1/3]", "l1", "l2", "[env-alpha:2/3]", "a1"]);
  });

  it("keeps the single-machine header available before and after expanding", () => {
    expect(
      layout(
        groupSidebarRowsByMachine(
          [thread("a1", alpha), thread("a2", alpha)],
          "pinned",
          view(),
          rowsOf,
        ),
      ),
    ).toEqual(["[env-alpha:0/1]", "a1", "a2"]);
  });

  it("keys headers per shelf so one machine can head several shelves", () => {
    const keys = (section: SidebarSection) =>
      groupSidebarRowsByMachine(threads, section, view(), rowsOf).flatMap((item) =>
        item.kind === "marker" ? [item.key] : [],
      );
    expect(keys("active")[0]).toBe("sidebar-machine:active:env-local");
    expect(keys("working")[0]).toBe("sidebar-machine:working:env-local");
  });

  it("groups active threads by project under machine shelves with collapse support", () => {
    const projA = ProjectId.make("proj-a");
    const projB = ProjectId.make("proj-b");
    const mixedThreads = [
      { id: ThreadId.make("t1"), environmentId: local, projectId: projA },
      { id: ThreadId.make("t2"), environmentId: local, projectId: projB },
      { id: ThreadId.make("t3"), environmentId: local, projectId: projA },
      { id: ThreadId.make("t4"), environmentId: local, projectId: undefined },
      { id: ThreadId.make("t5"), environmentId: alpha, projectId: projA },
    ];

    expect(layout(groupSidebarRowsByMachine(mixedThreads, "active", view(), rowsOf))).toEqual([
      "[env-local:0/2]",
      "[project:env-local:proj-a:2]",
      "t1",
      "t3",
      "[project:env-local:proj-b:1]",
      "t2",
      "t4",
      "[env-alpha:1/2]",
      "[project:env-alpha:proj-a:1]",
      "t5",
    ]);

    const collapsedView = view({
      collapsedProjectFolders: ["sidebar-project:env-local:proj-a"],
      selectedThreadKey: "env-local:t3",
    });
    expect(
      layout(groupSidebarRowsByMachine(mixedThreads, "active", collapsedView, rowsOf)),
    ).toEqual([
      "[env-local:0/2]",
      "[project:env-local:proj-a:2]",
      "t3",
      "[project:env-local:proj-b:1]",
      "t2",
      "t4",
      "[env-alpha:1/2]",
      "[project:env-alpha:proj-a:1]",
      "t5",
    ]);

    expect(layout(groupSidebarRowsByMachine(mixedThreads, "pinned", view(), rowsOf))).toEqual([
      "[env-local:0/2]",
      "t1",
      "t2",
      "t3",
      "t4",
      "[env-alpha:1/2]",
      "t5",
    ]);

    expect(
      layout(
        groupSidebarRowsByMachine(mixedThreads, "active", view({ grouping: "machine" }), rowsOf),
      ),
    ).toEqual(["[env-local:0/2]", "t1", "t2", "t3", "t4", "[env-alpha:1/2]", "t5"]);

    expect(
      layout(
        groupSidebarRowsByMachine(mixedThreads, "active", view({ grouping: "project" }), rowsOf),
      ),
    ).toEqual([
      "[project:env-local:proj-a:2]",
      "t1",
      "t3",
      "[project:env-local:proj-b:1]",
      "t2",
      "[project:env-alpha:proj-a:1]",
      "t5",
      "t4",
    ]);
  });
});

describe("machine headers in sidebar drops", () => {
  it("reorders visible rows without overwriting a folded machine's reserved pin key", () => {
    const folded = view({ collapsedMachineGroups: [machineGroupKey(alpha, "pinned")] });
    const pinned = [thread("p1", local), thread("hidden", alpha), thread("p2", local)];
    const items: SidebarListItem[] = [
      { kind: "marker", marker: "pinned-header" },
      ...groupSidebarRowsByMachine(pinned, "pinned", folded, rowsOf),
      { kind: "marker", marker: "pinned-divider" },
    ];
    const target = resolveSidebarDropTarget(items, "p1", "p2")!;
    const keys = new Map([
      ["p1", "f"],
      ["hidden", "z"],
      ["p2", "t"],
    ]);
    const plan = planSidebarThreadDrop({
      activeKey: "p1",
      activeSection: "pinned",
      target,
      pinnedOrder: ["p1", "hidden", "p2"],
      pinnedKeysById: keys,
      reorderableKeys: new Set(["p1", "hidden", "p2"]),
      activeOrder: [],
      activeKeysById: new Map(),
    });
    expect(plan.kind).toBe("reorder-pinned");
    if (plan.kind !== "reorder-pinned") throw new Error("Expected a pinned reorder");
    expect(plan.order).toEqual(["p2", "p1"]);
    expect(plan.assignments.every(({ id, orderKey }) => id !== "hidden" && orderKey !== "z")).toBe(
      true,
    );
    expect(keys.get("hidden")).toBe("z");
  });

  it("are addressed by their own key and never enter a saved order", () => {
    const items: SidebarListItem[] = [
      { kind: "marker", marker: "pinned-header" },
      ...groupSidebarRowsByMachine(
        [thread("p1", local), thread("p2", alpha)],
        "pinned",
        view(),
        rowsOf,
      ),
      { kind: "marker", marker: "pinned-divider" },
      ...groupSidebarRowsByMachine([thread("a1", local)], "active", view(), rowsOf),
      { kind: "marker", marker: "settled-header" },
    ];
    const alphaHeader = "sidebar-machine:pinned:env-alpha";
    expect(items.map(sidebarListItemId)).toContain(alphaHeader);
    expect(resolveSidebarDropTarget(items, "a1", alphaHeader)).toMatchObject({
      section: "pinned",
      pinnedOrder: ["p1", "a1", "p2"],
      activeOrder: [],
    });
  });
});

describe("moveMachineGroup", () => {
  const visible = [zulu, local, alpha, local];

  it("saves the whole visible order with the moved machine swapped", () => {
    expect(moveMachineGroup(visible, view(), alpha, 1)).toEqual([local, zulu, alpha]);
    expect(moveMachineGroup(visible, view({ machineOrder: [zulu] }), alpha, -1)).toEqual([
      zulu,
      alpha,
      local,
    ]);
  });

  it("does nothing at either edge or for a machine without rows", () => {
    expect(moveMachineGroup(visible, view(), local, -1)).toBeNull();
    expect(moveMachineGroup(visible, view(), zulu, 1)).toBeNull();
    expect(moveMachineGroup(visible, view(), EnvironmentId.make("env-gone"), 1)).toBeNull();
  });
});

describe("withConversationSort", () => {
  const shell = (id: string, environmentId: EnvironmentId, at: string) =>
    ({
      id,
      environmentId,
      createdAt: at,
      updatedAt: at,
      latestUserMessageAt: at,
    }) as unknown as EnvironmentThreadShell;
  const shells = [
    shell("old", alpha, "2026-10-01T00:00:00.000Z"),
    shell("new", zulu, "2026-10-03T00:00:00.000Z"),
    shell("mid", alpha, "2026-10-02T00:00:00.000Z"),
  ];
  const ids = (list: readonly EnvironmentThreadShell[]) => list.map((item) => item.id);

  it("replaces whatever order the upstream shelf sort produced", () => {
    const ordered = withConversationSort(shells, view({ grouping: "none" }));
    expect(ids(ordered)).toEqual(["new", "mid", "old"]);
    expect(ids(withConversationSort(shells.toReversed(), view({ grouping: "none" })))).toEqual(
      ids(ordered),
    );
  });

  it("keeps each machine's conversations together when grouped", () => {
    expect(ids(withConversationSort(shells, view()))).toEqual(["mid", "old", "new"]);
  });
});

describe("visibleSidebarKeys", () => {
  it("uses rendered shelf and machine order for keyboard jumps, ranges and traversal", () => {
    const shelves = [
      [thread("pin-a", alpha), thread("pin-l", local)],
      [thread("a1", alpha), thread("l1", local), thread("a2", alpha), thread("z1", zulu)],
      [thread("settled-l", local), thread("settled-z", zulu)],
    ];
    const folded = view({
      machineOrder: [zulu, local, alpha],
      collapsedMachineGroups: [machineGroupKey(alpha)],
    });
    const sections = ["pinned", "active", "settled"] as const;
    const sectionByKey = new Map(
      shelves.flatMap((shelf, index) =>
        shelf.map((thread) => [`${thread.environmentId}:${thread.id}`, sections[index]!] as const),
      ),
    );
    const visible = visibleSidebarKeys(shelves.flat(), sectionByKey, folded);
    const rendered = shelves.flatMap((shelf, index) =>
      groupSidebarRowsByMachine(shelf, sections[index]!, folded, rowsOf).flatMap((item) =>
        item.kind === "thread" ? [item.key] : [],
      ),
    );
    expect(visible).toEqual([
      "env-local:pin-l",
      "env-alpha:pin-a",
      "env-zulu:z1",
      "env-local:l1",
      "env-zulu:settled-z",
      "env-local:settled-l",
    ]);
    expect(visible.map((key) => key.split(":")[1])).toEqual(rendered);
    expect(
      visibleSidebarKeys(shelves.flat(), sectionByKey, { ...folded, grouping: "none" }),
    ).toEqual(shelves.flat().map((thread) => `${thread.environmentId}:${thread.id}`));
  });

  it("matches rendered project group order and ignores project collapse when grouping is none", () => {
    const projA = ProjectId.make("proj-a");
    const projB = ProjectId.make("proj-b");
    const activeThreads = [
      { id: ThreadId.make("a1"), environmentId: local, projectId: projA },
      { id: ThreadId.make("b1"), environmentId: local, projectId: projB },
      { id: ThreadId.make("a2"), environmentId: local, projectId: projA },
    ];
    const sectionByKey = new Map([
      [`${local}:a1`, "active" as const],
      [`${local}:b1`, "active" as const],
      [`${local}:a2`, "active" as const],
    ]);

    expect(visibleSidebarKeys(activeThreads, sectionByKey, view())).toEqual([
      `${local}:a1`,
      `${local}:a2`,
      `${local}:b1`,
    ]);

    const collapsedNone = view({
      grouping: "none",
      collapsedProjectFolders: [`sidebar-project:${local}:proj-a`],
    });
    expect(visibleSidebarKeys(activeThreads, sectionByKey, collapsedNone)).toEqual([
      `${local}:a1`,
      `${local}:b1`,
      `${local}:a2`,
    ]);
  });
});

describe("thread groups across folded machine sections", () => {
  const members: SidebarListItem[] = [
    { kind: "thread", key: "follower", section: "active", group: "G" },
    { kind: "thread", key: "sibling", section: "active", group: "G" },
  ];
  const lead: SidebarListItem = { kind: "thread", key: "lead", section: "active", group: "G" };
  const heading: SidebarListItem = {
    kind: "group",
    key: "heading:G",
    section: "active",
    group: "G",
  };
  const outline = { id: heading.key, group: { id: heading.group } };
  const outlines = new Map([
    ["lead", outline],
    ["follower", outline],
    ["sibling", outline],
  ]);
  const divider: SidebarListItem = { kind: "marker", marker: "pinned-divider" };
  const other: SidebarListItem = { kind: "thread", key: "other", section: "active" };
  const last: SidebarListItem = { kind: "thread", key: "last", section: "active" };
  const orderKeys = new Map([
    ["lead", "b"],
    ["follower", "d"],
    ["sibling", "f"],
    ["other", "h"],
    ["last", "p"],
  ]);

  it("restores the heading without asking a follower to hand off its order key", () => {
    const rows = restoreFoldedGroupHeadings([divider, ...members, other, last], outlines, "active");
    expect(rows).toEqual([divider, heading, ...members, other, last]);
    const target = resolveForkSidebarDropTarget(rows, "follower", "other", [
      "lead",
      "follower",
      "sibling",
    ]);
    expect(target).toMatchObject({ group: null });
    expect(target?.heir).toBeUndefined();
    const plan = planSidebarThreadDrop({
      activeKey: "follower",
      activeSection: "active",
      target: target!,
      pinnedOrder: [],
      activeOrder: [...orderKeys.keys()],
      pinnedKeysById: new Map(),
      activeKeysById: orderKeys,
      reorderableKeys: new Set(["follower", "other", "last"]),
    });
    expect(plan).toMatchObject({
      kind: "move-active",
      assignments: [{ id: "follower", orderKey: "l" }],
    });
  });

  it.each(["machine-header", "project-header"] as const)(
    "reorders a follower above its sibling after a %s without detaching it",
    (marker) => {
      const bucket: SidebarListItem = { kind: "marker", marker };
      const rows = [divider, heading, lead, bucket, ...members, other, last];
      const target = resolveForkSidebarDropTarget(rows, "sibling", "follower", [
        "lead",
        "follower",
        "sibling",
      ]);
      expect(target).toMatchObject({
        group: "G",
        activeOrder: ["lead", "sibling", "follower", "other", "last"],
        bounds: { before: "lead", after: "follower" },
      });
      const plan = planSidebarThreadDrop({
        activeKey: "sibling",
        activeSection: "active",
        target: target!,
        pinnedOrder: [],
        activeOrder: [...orderKeys.keys()],
        pinnedKeysById: new Map(),
        activeKeysById: orderKeys,
        reorderableKeys: new Set(orderKeys.keys()),
      });
      expect(plan).toMatchObject({
        kind: "move-active",
        assignments: [{ id: "sibling", orderKey: "c" }],
      });
    },
  );

  it.each(["machine-header", "project-header"] as const)(
    "reorders unpinned followers in a pinned group after a %s",
    (marker) => {
      const bucket = (key: string): SidebarListItem => ({ kind: "marker", marker, key });
      const rows: SidebarListItem[] = [
        bucket("lead-bucket"),
        { ...heading, section: "pinned" },
        { ...lead, section: "pinned" },
        bucket("followers"),
        { ...members[0]!, section: "pinned" },
        { ...members[1]!, section: "pinned" },
        divider,
      ];
      const order = ["lead", "follower", "sibling"];
      const target = resolveForkSidebarDropTarget(rows, "sibling", "follower", order);
      expect(target).toMatchObject({
        group: "G",
        above: ["lead"],
        bounds: { before: "lead", after: "follower" },
      });
      expect(
        planSidebarThreadDrop({
          activeKey: "sibling",
          activeSection: "active",
          target: target!,
          pinnedOrder: order,
          activeOrder: [],
          pinnedKeysById: new Map([
            ["lead", "e"],
            ["follower", null],
            ["sibling", null],
          ]),
          activeKeysById: new Map(),
          reorderableKeys: new Set(["follower", "sibling"]),
        }),
      ).toMatchObject({
        kind: "pin",
        order: ["lead", "sibling", "follower"],
        orderKey: "p",
        extraAssignments: [],
      });
    },
  );

  it("does not detach a member dropped above a continuation in a different bucket", () => {
    const bucket = (key: string): SidebarListItem => ({
      kind: "marker",
      marker: "machine-header",
      key,
    });
    const rows = [
      divider,
      heading,
      lead,
      bucket("remote"),
      members[0]!,
      bucket("other"),
      members[1]!,
    ];
    expect(
      resolveForkSidebarDropTarget(rows, "sibling", "follower", ["lead", "follower", "sibling"]),
    ).toBeNull();
  });

  it("keeps the folded lead first when reordering followers in a pinned group", () => {
    const rows: SidebarListItem[] = [
      { kind: "marker", marker: "machine-header", key: "folded-bucket" },
      { kind: "marker", marker: "machine-header", key: "open-bucket" },
      { ...heading, section: "pinned" },
      { ...members[0]!, section: "pinned" },
      { ...members[1]!, section: "pinned" },
      { ...other, section: "pinned" },
      divider,
    ];
    const target = resolveForkSidebarDropTarget(rows, "sibling", "follower", [
      "lead",
      "follower",
      "sibling",
    ]);
    expect(target).toMatchObject({
      group: "G",
      bounds: { before: "lead", after: "follower" },
    });
    const keys = new Map([
      ["lead", "e"],
      ["follower", "f"],
      ["sibling", "h"],
      ["other", "p"],
    ]);
    expect(
      planSidebarThreadDrop({
        activeKey: "sibling",
        activeSection: "pinned",
        target: target!,
        pinnedOrder: [...keys.keys()],
        activeOrder: [],
        pinnedKeysById: keys,
        activeKeysById: new Map(),
        reorderableKeys: new Set(["follower", "sibling", "other"]),
      }),
    ).toMatchObject({
      kind: "reorder-pinned",
      assignments: [{ id: "sibling", orderKey: "en" }],
    });
  });

  it("does not plan a write when a rejected drag falls back to the source row", () => {
    const rows: SidebarListItem[] = [
      divider,
      heading,
      lead,
      { kind: "marker", marker: "machine-header", key: "folded-bucket" },
      { kind: "marker", marker: "machine-header", key: "open-bucket" },
      ...members,
      other,
    ];
    expect(
      resolveForkSidebarDropTarget(rows, "sibling", "sibling", ["lead", "follower", "sibling"]),
    ).toBeNull();
    expect(resolveForkSidebarDropTarget(rows, heading.key, heading.key, undefined)).toBeNull();
  });

  it("keeps the original heading and handoff when the actual lead is visible", () => {
    const original = [divider, heading, lead, ...members, other, last];
    const rows = restoreFoldedGroupHeadings(original, outlines, "active");
    expect(rows).toEqual(original);
    expect(
      resolveForkSidebarDropTarget(rows, "lead", "other", ["lead", "follower", "sibling"])?.heir,
    ).toBe("follower");
  });
});

it("preserves upstream group order in Active without taking away explicit conversation sorts", () => {
  const prior = makeThreadFixture({ id: ThreadId.make("prior"), environmentId: local });
  const grouped = makeThreadFixture({
    id: ThreadId.make("grouped"),
    environmentId: local,
    group: { id: "batch", name: "Batch" },
    createdAt: "2099-01-01T00:00:00.000Z",
  });
  const active = [prior, grouped];
  expect(withConversationSort(active, view(), true)).toEqual(active);
  expect(withConversationSort(active, view({ sortOrder: "created_at" }), true)).toEqual([
    grouped,
    prior,
  ]);
});
