import {
  machineGroupKey,
  machineGroupThreadVisible,
  type MachineGroupSection,
} from "@t3tools/client-runtime/state/machine-group-collapse";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import type {
  ThreadListPendingTask,
  ThreadListItem,
  ThreadListLayout,
  ThreadListRowItem,
  ThreadListProjectFolders,
  ThreadListThreadRow,
} from "@t3tools/client-runtime/state/thread-list";
import {
  getSidebarConversationSortCriterion,
  isSidebarConversationSortReversed,
  selectSidebarConversationSortOrder,
  sortSidebarConversations,
  type SidebarConversationSortCriterion,
} from "@t3tools/client-runtime/state/thread-sort";
import {
  countWorkingThreads,
  filterWorkingThreads,
} from "@t3tools/client-runtime/state/working-sidebar-view";
import type { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import type { EnvironmentMachineKind } from "@t3tools/contracts/environment";
import {
  isSidebarMachineGrouping,
  SidebarConversationGrouping,
  SidebarConversationSortOrder,
  toggleSidebarGroupingDimension,
} from "@t3tools/contracts/settings";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { mSource, msg, type M, type Msg } from "gt-i18n";

/** The fork's Home list choices, saved on the device beside the upstream preferences. */
export interface ForkConversationOptions {
  readonly sortOrder: SidebarConversationSortOrder;
  readonly grouping: SidebarConversationGrouping;
  readonly workingOnly: boolean;
  readonly workingFirst: boolean;
  readonly machineOrder: ReadonlyArray<string>;
}

export const DEFAULT_FORK_CONVERSATION_OPTIONS: ForkConversationOptions = {
  sortOrder: "updated_at",
  grouping: "none",
  workingOnly: false,
  workingFirst: false,
  machineOrder: [],
};

const decodeJson = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown));

const fieldOr = <A>(schema: Schema.Schema<A>, value: unknown, fallback: A): A =>
  Schema.is(schema)(value) ? value : fallback;

export function decodeForkConversationOptions(raw: string | undefined): ForkConversationOptions {
  const parsed = raw === undefined ? Option.none() : decodeJson(raw);
  const record =
    Option.isSome(parsed) && typeof parsed.value === "object" && parsed.value !== null
      ? (parsed.value as Record<string, unknown>)
      : {};
  return {
    sortOrder: fieldOr(
      SidebarConversationSortOrder,
      record.sortOrder,
      DEFAULT_FORK_CONVERSATION_OPTIONS.sortOrder,
    ),
    grouping: fieldOr(
      SidebarConversationGrouping,
      record.grouping,
      DEFAULT_FORK_CONVERSATION_OPTIONS.grouping,
    ),
    workingOnly: record.workingOnly === true,
    workingFirst: record.workingFirst === true,
    machineOrder: Array.isArray(record.machineOrder)
      ? record.machineOrder.filter((id): id is string => typeof id === "string")
      : [],
  };
}

export function encodeForkConversationOptions(options: ForkConversationOptions): string {
  return JSON.stringify(options);
}

/** A chosen sort or machine grouping replaces the saved manual order of the main list. */
export function forkConversationOrderLocked(options: ForkConversationOptions): boolean {
  return options.sortOrder !== "updated_at" || isSidebarMachineGrouping(options.grouping);
}

/** Saved machines first in their saved order; the rest alphabetically by id. */
export function compareMachineOrder(preferredOrder: ReadonlyArray<string>) {
  return (left: string, right: string) => {
    const a = preferredOrder.indexOf(left);
    const b = preferredOrder.indexOf(right);
    return (
      (a < 0 ? Number.MAX_SAFE_INTEGER : a) - (b < 0 ? Number.MAX_SAFE_INTEGER : b) ||
      left.localeCompare(right)
    );
  };
}

/** The full machine order after moving one machine group up or down, or null at an edge. */
export function moveMachineInOrder(
  environmentIds: ReadonlyArray<string>,
  preferredOrder: ReadonlyArray<string>,
  environmentId: string,
  delta: -1 | 1,
  visibleMachines: ReadonlyArray<string> = environmentIds,
): string[] | null {
  const order = compareMachineOrder(preferredOrder);
  const visible = [...new Set(visibleMachines)].sort(order);
  const visibleIndex = visible.indexOf(environmentId);
  const neighbor = visible[visibleIndex + delta];
  if (visibleIndex < 0 || neighbor === undefined) return null;
  const ordered = [...new Set([...environmentIds, ...visible])].sort(order);
  const index = ordered.indexOf(environmentId);
  const target = ordered.indexOf(neighbor);
  [ordered[index], ordered[target]] = [ordered[target]!, ordered[index]!];
  return ordered;
}

function continuesGroup(item: ThreadListItem, previous: ThreadListItem | undefined): boolean {
  // A collapsed group may show its selected non-first row without an outline heading.
  // Never treat that row as a continuation of an unrelated row or another group.
  return (
    item.outline?.heading === null &&
    item.thread.group != null &&
    item.thread.group.id === previous?.thread.group?.id
  );
}

/** Pinned rows lead the main list; the heading also identifies hidden pinned-group heads. */
function pinnedRunLength(layout: ThreadListLayout, end: number): number {
  const { items } = layout;
  const pinnedKeys = new Set(
    (layout.groupHeadings ?? []).flatMap(({ heading }) =>
      heading.section === "pinned" ? heading.threadKeys : [],
    ),
  );
  let index = 0;
  while (
    index < end &&
    (items[index]!.pinned ||
      pinnedKeys.has(threadKey(items[index]!)) ||
      (index > 0 && continuesGroup(items[index]!, items[index - 1])))
  )
    index += 1;
  return index;
}

/** Sorts thread groups as units by their first thread, so a group stays together. */
function sortGroupUnits(
  items: ReadonlyArray<ThreadListItem>,
  order: SidebarConversationSortOrder,
  nowMs: number,
): ThreadListItem[] {
  const units: ThreadListItem[][] = [];
  for (const item of items) {
    const last = units.at(-1);
    if (last !== undefined && continuesGroup(item, last.at(-1))) last.push(item);
    else units.push([item]);
  }
  const unitByHead = new Map(units.map((unit) => [unit[0]!.thread, unit] as const));
  return sortSidebarConversations(
    units.map((unit) => unit[0]!.thread),
    order,
    nowMs,
  ).flatMap((thread) => unitByHead.get(thread) ?? []);
}

/** Older settled pages belong to a visible shelf, not the Working-only filter or search. */
export function settledShelfPagePolicy(
  options: ForkConversationOptions,
  searching: boolean,
  expanded: boolean,
  visibleCount: number,
) {
  const show = expanded && (!options.workingOnly || searching);
  return { expanded: show, visibleCount: show && !searching ? visibleCount : 0 };
}

export function configureForkProjectFolders(
  threads: ReadonlyArray<EnvironmentThreadShell>,
  projectFolders: ThreadListProjectFolders | null,
  options: ForkConversationOptions,
  searching: boolean,
  nowMs: number,
) {
  if (searching) return { threads, projectFolders };
  // Filter before upstream builds group membership and heading actions, including collapsed groups.
  const visibleThreads = filterWorkingThreads(threads, options.workingOnly);
  if (projectFolders === null) return { threads: visibleThreads, projectFolders };
  return {
    threads: visibleThreads,
    projectFolders: {
      ...projectFolders,
      ...(options.workingOnly
        ? { groups: projectFolders.groups.map((group) => ({ ...group, keepEmpty: false })) }
        : {}),
      ...(options.sortOrder === "updated_at"
        ? {}
        : { orderThreads: (rows) => sortSidebarConversations(rows, options.sortOrder, nowMs) }),
    } satisfies ThreadListProjectFolders,
  };
}

const threadKey = (item: ThreadListItem) => `${item.thread.environmentId}:${item.thread.id}`;

/** Reposition each upstream group heading after rearranging its rows. Collapsed groups with no
 * visible members retain a heading at their next surviving section boundary or the section end. */
function remapGroupHeadings(
  layout: ThreadListLayout,
  items: ReadonlyArray<ThreadListItem>,
  bounds: {
    readonly pinnedEnd: number;
    readonly activeEnd: number;
    readonly workingEnd: number;
    readonly nextPinnedEnd: number;
    readonly nextActiveEnd: number;
    readonly nextWorkingEnd: number;
    readonly workingOnly: boolean;
  },
): ThreadListLayout["groupHeadings"] {
  if (layout.groupHeadings === undefined) return undefined;
  const oldSnoozedEnd = layout.settledShelfHeaderIndex ?? layout.items.length;
  const newSnoozedEnd = bounds.workingOnly
    ? bounds.nextWorkingEnd
    : bounds.nextWorkingEnd + oldSnoozedEnd - bounds.workingEnd;
  const sections = {
    pinned: [0, bounds.pinnedEnd, 0, bounds.nextPinnedEnd],
    active: [bounds.pinnedEnd, bounds.activeEnd, bounds.nextPinnedEnd, bounds.nextActiveEnd],
    working: [bounds.activeEnd, bounds.workingEnd, bounds.nextActiveEnd, bounds.nextWorkingEnd],
    snoozed: [bounds.workingEnd, oldSnoozedEnd, bounds.nextWorkingEnd, newSnoozedEnd],
    settled: [oldSnoozedEnd, layout.items.length, newSnoozedEnd, items.length],
  } as const;
  const indices = new Map(items.map((item, index) => [threadKey(item), index]));
  return layout.groupHeadings
    .flatMap(({ heading, index }) => {
      if (bounds.workingOnly && (heading.section === "snoozed" || heading.section === "settled"))
        return [];
      const [oldStart, oldEnd, newStart, newEnd] = sections[heading.section];
      const visible = heading.threadKeys.flatMap((key) => {
        const row = indices.get(key);
        return row !== undefined && row >= newStart && row < newEnd ? [row] : [];
      });
      if (visible.length > 0) return [{ heading, index: Math.min(...visible) }];
      if (!heading.collapsed) return [];
      const first = Math.max(index, oldStart);
      const successor = layout.items
        .slice(first, oldEnd)
        .find(
          (item, offset) =>
            !continuesGroup(
              item,
              first + offset > oldStart ? layout.items[first + offset - 1] : undefined,
            ) && indices.has(threadKey(item)),
        );
      const mapped = successor === undefined ? undefined : indices.get(threadKey(successor));
      return [
        {
          heading,
          index: mapped !== undefined && mapped >= newStart && mapped < newEnd ? mapped : newEnd,
        },
      ];
    })
    .sort((a, b) => a.index - b.index);
}

/**
 * Applies the chosen sort to the main list and the Working shelf, and the Working-only filter,
 * to a layout from client-runtime's `buildThreadListItems`. Pinned, snoozed and settled rows
 * keep their order. Folders are ordered before their previews are selected.
 */
export function arrangeForkConversationLayout(
  layout: ThreadListLayout,
  options: ForkConversationOptions,
  searching: boolean,
  nowMs: number,
): ThreadListLayout {
  const folders = layout.projectFolders != null;
  const sorted = !folders && options.sortOrder !== "updated_at";
  if (searching || (!sorted && !options.workingOnly)) {
    return layout;
  }
  const { items } = layout;
  const workingEnd =
    layout.snoozedShelfHeaderIndex ?? layout.settledShelfHeaderIndex ?? items.length;
  const activeEnd = layout.workingShelfHeaderIndex ?? workingEnd;
  const pinnedEnd = pinnedRunLength(layout, activeEnd);
  const threads = items.map((item) => item.thread);
  const working =
    options.workingOnly && !folders ? new Set(filterWorkingThreads(threads, true)) : null;
  const visible = (section: ReadonlyArray<ThreadListItem>) =>
    working === null ? section : section.filter((item) => working.has(item.thread));
  const arrange = (section: ReadonlyArray<ThreadListItem>) =>
    sorted ? sortGroupUnits(visible(section), options.sortOrder, nowMs) : visible(section);
  const pinned = visible(items.slice(0, pinnedEnd));
  const main = [...pinned, ...arrange(items.slice(pinnedEnd, activeEnd))];
  const head = [...main, ...arrange(items.slice(activeEnd, workingEnd))];
  const tail = options.workingOnly ? [] : items.slice(workingEnd);
  const shift = head.length - workingEnd;
  const next = [...head, ...tail].map((item, index, all) => {
    const isLast = index === all.length - 1;
    return item.isLast === isLast ? item : { ...item, isLast };
  });
  const groupHeadings = remapGroupHeadings(layout, next, {
    pinnedEnd,
    activeEnd,
    workingEnd,
    nextPinnedEnd: pinned.length,
    nextActiveEnd: main.length,
    nextWorkingEnd: head.length,
    workingOnly: options.workingOnly,
  });
  return {
    ...layout,
    items: next,
    ...(groupHeadings === undefined ? {} : { groupHeadings }),
    workingShelfHeaderIndex: layout.workingShelfHeaderIndex === null ? null : main.length,
    snoozedShelfHeaderIndex: options.workingOnly
      ? null
      : layout.snoozedShelfHeaderIndex === null
        ? null
        : layout.snoozedShelfHeaderIndex + shift,
    settledShelfHeaderIndex: options.workingOnly
      ? null
      : layout.settledShelfHeaderIndex === null
        ? null
        : layout.settledShelfHeaderIndex + shift,
    snoozedCount: options.workingOnly ? 0 : layout.snoozedCount,
    settledCount: options.workingOnly ? 0 : layout.settledCount,
    hiddenSettledCount: options.workingOnly ? 0 : layout.hiddenSettledCount,
    listedSettledThreads: options.workingOnly ? [] : layout.listedSettledThreads,
  };
}

export interface ForkMachineHeaderListItem {
  readonly type: "fork-machine-header";
  readonly key: string;
  readonly label: string;
  readonly environmentId: string;
  readonly position: number;
  readonly count: number;
  readonly visibleMachines: ReadonlyArray<string>;
  readonly machineKind: EnvironmentMachineKind | undefined;
  readonly collapsible: boolean;
  readonly collapsed: boolean;
  readonly section: MachineGroupSection;
}

/** Marks where the main list resumes after a Working shelf placed above it. */
export interface ForkWorkingDividerListItem {
  readonly type: "fork-working-divider";
  readonly key: "fork-working-divider";
}

/** A pending task names its machine, so a machine header can lead it. */
export type ForkPendingTask = ThreadListPendingTask & { readonly environmentId: string };

export type ForkConversationListItem<P extends ForkPendingTask = ForkPendingTask> =
  | ThreadListRowItem<P>
  | ForkMachineHeaderListItem
  | ForkWorkingDividerListItem;

export function isForkListItem<P extends ForkPendingTask>(
  item: ForkConversationListItem<P>,
): item is ForkMachineHeaderListItem | ForkWorkingDividerListItem {
  return item.type === "fork-machine-header" || item.type === "fork-working-divider";
}

function isThreadRow<P extends ForkPendingTask>(
  item: ForkConversationListItem<P>,
): item is ThreadListThreadRow {
  return item.type === "list-thread";
}

/** Moves the Working shelf above the main list, after pending and pinned rows. */
function placeWorkingFirst<P extends ForkPendingTask>(
  items: ReadonlyArray<ForkConversationListItem<P>>,
) {
  const start = items.findIndex((item) => item.type === "list-working-shelf");
  if (start < 0) return items;
  let end = start + 1;
  while (true) {
    const item = items[end];
    if (
      item?.type !== "list-thread" &&
      !(item?.type === "list-group" && item.heading.section === "working")
    )
      break;
    end += 1;
  }
  let insertion = 0;
  let previousPinned: ThreadListItem | undefined;
  let pinnedMembers: ReadonlySet<string> | undefined;
  for (const item of items.slice(0, start)) {
    if (item.type === "list-pending") {
      insertion += 1;
      continue;
    }
    if (item.type === "list-group" && item.heading.section === "pinned") {
      pinnedMembers = new Set(item.heading.threadKeys);
      previousPinned = undefined;
      insertion += 1;
      continue;
    }
    if (
      isThreadRow(item) &&
      (item.item.pinned ||
        pinnedMembers?.has(threadKey(item.item)) ||
        continuesGroup(item.item, previousPinned))
    ) {
      previousPinned = item.item;
      insertion += 1;
      continue;
    }
    break;
  }
  const main = items.slice(insertion, start);
  if (main.length === 0) return items;
  const divider: ForkWorkingDividerListItem = {
    type: "fork-working-divider",
    key: "fork-working-divider",
  };
  return [
    ...items.slice(0, insertion),
    ...items.slice(start, end),
    divider,
    ...main,
    ...items.slice(end),
  ];
}

interface MachineContext {
  readonly labels: ReadonlyMap<string, string>;
  readonly machineKinds: ReadonlyMap<string, EnvironmentMachineKind>;
  readonly machineOrder: ReadonlyArray<string>;
  readonly resolve: M;
}

/** Splits each run of thread rows into machine sections in the saved machine order. */
function groupByMachine<P extends ForkPendingTask>(
  items: ReadonlyArray<ForkConversationListItem<P>>,
  context: MachineContext,
): ForkConversationListItem<P>[] {
  const order = compareMachineOrder(context.machineOrder);
  const grouped: ForkConversationListItem<P>[] = [];
  let shelf: MachineGroupSection = "active";
  let runIndex = 0;
  let cursor = 0;
  while (cursor < items.length) {
    const item = items[cursor]!;
    if (item.type === "fork-working-divider") shelf = "active";
    else if (item.type === "list-working-shelf") shelf = "working";
    else if (item.type === "list-snoozed-shelf") shelf = "snoozed";
    else if (item.type === "list-settled-shelf") shelf = "settled";
    if (item.type === "list-group") {
      grouped.push(item);
      cursor += 1;
      const memberKeys = new Set(item.heading.threadKeys);
      while (cursor < items.length) {
        const member = items[cursor]!;
        if (!isThreadRow(member) || !memberKeys.has(threadKey(member.item))) break;
        grouped.push(member);
        cursor += 1;
      }
      continue;
    }
    if (!isThreadRow(item)) {
      grouped.push(item);
      cursor += 1;
      continue;
    }
    const pinned = item.item.pinned;
    const run: ThreadListThreadRow[] = [];
    while (cursor < items.length) {
      const row = items[cursor]!;
      if (!isThreadRow(row)) break;
      const rowPinned = row.item.pinned || (pinned && continuesGroup(row.item, run.at(-1)?.item));
      if (rowPinned !== pinned) break;
      run.push(row);
      cursor += 1;
    }
    const section: MachineGroupSection = pinned ? "pinned" : shelf;
    const rowsByMachine = new Map<string, ThreadListThreadRow[]>();
    for (const row of run) {
      const id = row.item.thread.environmentId;
      const rows = rowsByMachine.get(id);
      if (rows === undefined) rowsByMachine.set(id, [row]);
      else rows.push(row);
    }
    const machines = [...rowsByMachine.keys()].sort(order);
    for (const [position, environmentId] of machines.entries()) {
      grouped.push({
        type: "fork-machine-header",
        key: `fork-machine:${section}:${runIndex}:${environmentId}`,
        label: context.labels.get(environmentId) ?? context.resolve(msg("Machine")),
        environmentId,
        position,
        count: machines.length,
        visibleMachines: machines,
        machineKind: context.machineKinds.get(environmentId),
        collapsible: false,
        collapsed: false,
        section,
      });
      grouped.push(...rowsByMachine.get(environmentId)!);
    }
    runIndex += 1;
  }
  // A machine represented only by an intact group still needs status and controls.
  return [...withMachineContext(grouped, context, true)];
}

/** Keeps each machine's status, Slurm time and warm switch reachable without grouping. */
function withMachineContext<P extends ForkPendingTask>(
  items: ReadonlyArray<ForkConversationListItem<P>>,
  context: MachineContext,
  missingOnly = false,
): ReadonlyArray<ForkConversationListItem<P>> {
  const ids = new Set<string>();
  const alreadyGrouped = new Set<string>();
  for (const item of items) {
    if (item.type === "list-thread") ids.add(item.item.thread.environmentId);
    else if (item.type === "list-pending") ids.add(item.pendingTask.environmentId);
    else if (item.type === "list-group") for (const id of item.heading.environmentIds) ids.add(id);
    else if (item.type === "fork-machine-header") alreadyGrouped.add(item.environmentId);
  }
  if (ids.size === 0) return items;
  const ordered = [...ids].sort(compareMachineOrder(context.machineOrder));
  const headers = ordered.flatMap((environmentId, position): ForkMachineHeaderListItem[] =>
    missingOnly && alreadyGrouped.has(environmentId)
      ? []
      : [
          {
            type: "fork-machine-header",
            key: `fork-machine-context:${environmentId}`,
            label: context.labels.get(environmentId) ?? context.resolve(msg("Machine")),
            environmentId,
            position,
            count: ordered.length,
            visibleMachines: ordered,
            machineKind: context.machineKinds.get(environmentId) ?? "server",
            collapsible: false,
            collapsed: false,
            section: "active",
          },
        ],
  );
  return [...headers, ...items];
}

export interface ForkListArrangement {
  readonly options: ForkConversationOptions;
  readonly searching: boolean;
  readonly labels: ReadonlyMap<string, string>;
  readonly machineKinds: ReadonlyMap<string, EnvironmentMachineKind>;
  readonly collapsedMachineGroups: ReadonlyArray<string>;
  readonly selectedThreadKey: string | null;
}

/** Preserves upstream row order unless a selected sort, grouping, or filter overrides it. */
export function arrangeForkConversationItems<P extends ForkPendingTask>(
  items: ReadonlyArray<ThreadListRowItem<P>>,
  input: ForkListArrangement,
  resolve: M = mSource,
): ForkConversationListItem<P>[] {
  const { options } = input;
  const grouped = isSidebarMachineGrouping(options.grouping);
  const context: MachineContext = {
    labels: input.labels,
    machineKinds: input.machineKinds,
    machineOrder: options.machineOrder,
    resolve,
  };
  const filtered: ReadonlyArray<ForkConversationListItem<P>> =
    options.workingOnly && !input.searching
      ? items.filter((item) => item.type !== "list-pending")
      : items;
  const placed = options.workingFirst && !input.searching ? placeWorkingFirst(filtered) : filtered;
  const arranged = grouped ? groupByMachine(placed, context) : withMachineContext(placed, context);
  // A sort leaves pinned rows in their saved order; machine sections split them too.
  const sortLocked = forkConversationOrderLocked(options);
  const collapsible = grouped && !input.searching;
  const searchQuery = input.searching ? "search" : "";
  let section: MachineGroupSection = "active";
  let memberKeys: ReadonlySet<string> | null = null;
  const visible: ForkConversationListItem<P>[] = [];
  for (const item of arranged) {
    if (item.type === "list-group") {
      memberKeys = new Set(item.heading.threadKeys);
      visible.push(item);
      continue;
    }
    if (item.type === "fork-machine-header") {
      memberKeys = null;
      section = item.section;
      if (item.key.startsWith("fork-machine-context:")) {
        visible.push(item);
        continue;
      }
      const collapsed =
        collapsible &&
        input.collapsedMachineGroups.includes(machineGroupKey(item.environmentId, item.section));
      visible.push(collapsible || collapsed ? { ...item, collapsible, collapsed } : item);
      continue;
    }
    if (isThreadRow(item)) {
      const inGroup = memberKeys?.has(threadKey(item.item)) === true;
      if (!inGroup) memberKeys = null;
      if (
        !inGroup &&
        !machineGroupThreadVisible(item.item.thread, {
          section,
          grouping: options.grouping,
          collapsedMachineGroups: input.collapsedMachineGroups,
          selectedThreadKey: input.selectedThreadKey,
          searchQuery,
        })
      ) {
        continue;
      }
      const locked = grouped || (sortLocked && !item.item.pinned);
      visible.push(
        locked && (item.canMoveUp || item.canMoveDown)
          ? { ...item, canMoveUp: false, canMoveDown: false }
          : item,
      );
      continue;
    }
    memberKeys = null;
    visible.push(item);
  }
  return visible.map((item, index) => {
    if (item.type !== "list-thread" && item.type !== "list-pending") return item;
    const next = visible[index + 1];
    const showTrailingDivider =
      next?.type === "list-thread" || (next?.type === "list-pending" && !next.showPendingDivider);
    return showTrailingDivider === item.showTrailingDivider
      ? item
      : { ...item, showTrailingDivider };
  });
}

/** Unsettled, unarchived threads per machine, as apps/mobile's filter counts them. */
export function countOpenThreadsByMachine(
  threads: ReadonlyArray<
    Pick<EnvironmentThreadShell, "environmentId" | "archivedAt" | "settledOverride">
  >,
): ReadonlyMap<string, number> {
  const counts = new Map<string, number>();
  for (const thread of threads) {
    if (thread.archivedAt !== null || thread.settledOverride === "settled") continue;
    counts.set(thread.environmentId, (counts.get(thread.environmentId) ?? 0) + 1);
  }
  return counts;
}

export function machineSummary(counts: ReadonlyMap<string, number>): string {
  const total = [...counts.values()].reduce((sum, count) => sum + count, 0);
  return `${counts.size} ${counts.size === 1 ? "machine" : "machines"} · ${total} active`;
}

/** An environment filter option: its name, open-thread count and any Slurm time left. */
export function machineFilterLabel(
  label: string,
  count: number | undefined,
  slurmTimeLeft: string | null,
): string {
  return [count !== undefined && count > 0 ? `${label} (${count})` : label, slurmTimeLeft]
    .filter(Boolean)
    .join(" · ");
}

export function countWorkingInScope(
  threads: ReadonlyArray<EnvironmentThreadShell>,
  environmentId: EnvironmentId | null,
  projectRefs: ReadonlyArray<{
    readonly environmentId: EnvironmentId;
    readonly projectId: ProjectId;
  }> | null,
): number {
  return countWorkingThreads(threads, {
    environmentId,
    scopedProjectKeys:
      projectRefs === null
        ? null
        : new Set(projectRefs.map((ref) => `${ref.environmentId}:${ref.projectId}`)),
  });
}

/** A native filter menu section, shaped like `ui/NavigationBar.tsx`'s `FilterGroup`. */
export interface ForkFilterGroup {
  readonly items: ReadonlyArray<{
    readonly id: string;
    readonly title: string;
    readonly group: string;
    readonly on: boolean;
  }>;
  readonly select: (id: string) => boolean;
}

const SORT_CHOICES = [
  ["updated_at", msg("Recent activity")],
  ["created_at", msg("Created")],
  ["cache_expiry", msg("Cache expiry")],
] as const satisfies ReadonlyArray<readonly [SidebarConversationSortCriterion, string | Msg]>;

function directionLabel(
  criterion: SidebarConversationSortCriterion,
  order: SidebarConversationSortOrder,
  resolve: M,
): string {
  const reversed =
    getSidebarConversationSortCriterion(order) === criterion &&
    isSidebarConversationSortReversed(order);
  if (criterion === "cache_expiry")
    return reversed ? resolve(msg("Latest first")) : resolve(msg("Soonest first"));
  return reversed ? resolve(msg("Oldest first")) : resolve(msg("Newest first"));
}

/**
 * Status, sort and grouping menus for the Home filter chips (and Android's header filter menu).
 * Choosing the selected sort again reverses it.
 */
export function forkConversationFilterGroups(
  input: {
    readonly options: ForkConversationOptions;
    readonly workingCount: number;
    readonly workingShelfEnabled: boolean;
    readonly machineSummary: string | null;
    readonly update: (patch: Partial<ForkConversationOptions>) => void;
  },
  resolve: M = mSource,
): ForkFilterGroup[] {
  const { options, update } = input;
  const status = resolve(msg("Status"));
  const sort = resolve(msg("Sort conversations"));
  const grouping = resolve(msg("Group conversations"));
  const workingTitle = `${resolve(msg("Working only"))} (${input.workingCount.toLocaleString()})`;
  const criterion = getSidebarConversationSortCriterion(options.sortOrder);
  const statusGroup: ForkFilterGroup = {
    items: [
      {
        id: "fork-status:all",
        title: resolve(msg("Show all")),
        group: status,
        on: !options.workingOnly,
      },
      { id: "fork-status:working", title: workingTitle, group: status, on: options.workingOnly },
    ],
    select: (id) => {
      if (id !== "fork-status:all" && id !== "fork-status:working") return false;
      update({ workingOnly: id === "fork-status:working" });
      return true;
    },
  };
  const sortGroup: ForkFilterGroup = {
    items: [
      ...SORT_CHOICES.map(([value, title]) => ({
        id: `fork-sort:${value}`,
        title: `${resolve(title)} · ${directionLabel(value, options.sortOrder, resolve)}`,
        group: sort,
        on: criterion === value,
      })),
      ...(input.workingShelfEnabled
        ? [
            {
              id: "fork-working:first",
              title: resolve(msg("Working above main list")),
              group: resolve(msg({ context: "thread list section" })`Working`),
              on: options.workingFirst,
            },
          ]
        : []),
    ],
    select: (id) => {
      if (id === "fork-working:first") {
        update({ workingFirst: !options.workingFirst });
        return true;
      }
      const choice = SORT_CHOICES.find(([value]) => id === `fork-sort:${value}`);
      if (choice === undefined) return false;
      update({ sortOrder: selectSidebarConversationSortOrder(options.sortOrder, choice[0]) });
      return true;
    },
  };
  const byMachine = input.machineSummary
    ? resolve(msg`By machine · ${{ summary: input.machineSummary }}`)
    : resolve(msg("By machine"));
  const groupingGroup: ForkFilterGroup = {
    items: [
      {
        id: "fork-grouping:none",
        title: resolve(msg("No grouping")),
        group: grouping,
        on: !isSidebarMachineGrouping(options.grouping),
      },
      {
        id: "fork-grouping:machine",
        title: byMachine,
        group: grouping,
        on: isSidebarMachineGrouping(options.grouping),
      },
    ],
    select: (id) => {
      if (id !== "fork-grouping:none" && id !== "fork-grouping:machine") return false;
      const wanted = id === "fork-grouping:machine";
      if (wanted !== isSidebarMachineGrouping(options.grouping)) {
        update({ grouping: toggleSidebarGroupingDimension(options.grouping, "machine") });
      }
      return true;
    },
  };
  return [statusGroup, sortGroup, groupingGroup];
}
