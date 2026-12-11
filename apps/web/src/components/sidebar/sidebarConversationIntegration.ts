import { scopeThreadRef, scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { EnvironmentId } from "@t3tools/contracts";
import {
  resolveSidebarDropTarget,
  sidebarListItemId,
  type SidebarListItem,
  type SidebarSection,
} from "../Sidebar.logic";

import {
  groupSidebarRowsByMachine,
  type SidebarConversationView,
} from "./sidebarConversationGroups";

type RowOutline = {
  readonly id: string;
  readonly group: { readonly id: string };
};

export function forkSidebarThreadRows(
  list: readonly EnvironmentThreadShell[],
  section: SidebarSection,
  view: Omit<SidebarConversationView, "sortOrder">,
  outlines: ReadonlyMap<string, RowOutline>,
  rowsOf: (list: readonly EnvironmentThreadShell[], section: SidebarSection) => SidebarListItem[],
): SidebarListItem[] {
  const rows = groupSidebarRowsByMachine(list, section, view, (threads, section, folderRow) => {
    const rows = rowsOf(threads, section);
    if (folderRow === undefined) return rows;
    return rows.map((row) => (row.kind === "thread" ? { ...row, folderRow } : row));
  });
  return restoreFoldedGroupHeadings(rows, outlines, section);
}

/** Keep the expand control reachable when a folded bucket hides the group's lead. */
export function restoreFoldedGroupHeadings(
  rows: SidebarListItem[],
  outlines: ReadonlyMap<string, RowOutline>,
  section: SidebarSection,
): SidebarListItem[] {
  if (outlines.size === 0) return rows;
  const headings = new Set(rows.flatMap((item) => (item.kind === "group" ? [item.key] : [])));
  return rows.flatMap((item): SidebarListItem[] => {
    if (item.kind !== "thread" || !item.group) return [item];
    const outline = outlines.get(item.key);
    if (!outline || headings.has(outline.id)) return [item];
    headings.add(outline.id);
    return [{ kind: "group", key: outline.id, section, group: outline.group.id }, item];
  });
}

const isBucketHeader = (row: SidebarListItem | undefined) =>
  row?.kind === "marker" && (row.marker === "machine-header" || row.marker === "project-header");

export function createForkSidebarDropResolver(
  items: readonly SidebarListItem[],
  outlines: ReadonlyMap<string, { readonly members: readonly EnvironmentThreadShell[] }>,
) {
  return (activeKey: string, overId: string) =>
    resolveForkSidebarDropTarget(
      items,
      activeKey,
      overId,
      outlines
        .get(activeKey)
        ?.members.map((thread) => scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id))),
    );
}

export function resolveForkSidebarDropTarget(
  items: readonly SidebarListItem[],
  activeKey: string,
  overId: string,
  memberKeys: readonly string[] | undefined,
): ReturnType<typeof resolveSidebarDropTarget> {
  // The collision detector uses the source row as its fallback for a rejected drop.
  if (activeKey === overId) return null;
  const target = resolveSidebarDropTarget(items, activeKey, overId);
  if (!target || !memberKeys?.length) return target;

  // A restored heading can sit above a follower. Only the true lead can pass its key on.
  const { heir, ...withoutHeir } = target;
  const drop = heir === undefined || memberKeys[0] === activeKey ? target : withoutHeir;
  if (drop.section === "settled") return drop;

  // A bucket can separate the group, or its restored heading can hide the real ordering bound.
  const overIndex = items.findIndex((row) => sidebarListItemId(row) === overId);
  const over = items[overIndex];
  const prior = items[overIndex - 1];
  if (
    over?.kind !== "thread" ||
    over.group === undefined ||
    over.section !== drop.section ||
    !memberKeys.includes(overId)
  ) {
    return drop;
  }
  const startsContinuation =
    (drop.group === null && isBucketHeader(prior)) ||
    (drop.group === over.group &&
      prior?.kind === "group" &&
      prior.group === over.group &&
      !items.some((row) => row.kind === "thread" && row.key === memberKeys[0]));
  if (!startsContinuation) return drop;

  // This slot only represents reordering inside the same bucket, not moving machines/projects.
  const activeIndex = items.findIndex((row) => sidebarListItemId(row) === activeKey);
  const active = items[activeIndex];
  if (
    activeIndex <= overIndex ||
    active?.kind !== "thread" ||
    active.section !== over.section ||
    active.group !== over.group ||
    items.slice(overIndex, activeIndex).some(isBucketHeader)
  ) {
    return null;
  }

  const otherMembers = memberKeys.filter((key) => key !== activeKey);
  const overMemberIndex = otherMembers.indexOf(overId);
  const before = otherMembers[overMemberIndex - 1];
  // Without a predecessor this reorder would also move the whole group's lead.
  if (before === undefined || memberKeys[0] === activeKey) return null;
  return {
    ...drop,
    group: over.group,
    bounds: { before, after: overId },
    above: otherMembers.slice(0, overMemberIndex),
  };
}

/** A header's count also changes the rows to render, even when thread IDs stay the same. */
export function threadRowsKey(items: readonly SidebarListItem[]): string {
  return items
    .map((item) =>
      item.kind === "marker"
        ? (item.key ?? item.marker) + (item.groupCount !== undefined ? `:${item.groupCount}` : "")
        : item.section +
          ":" +
          item.key +
          (item.kind === "thread" && item.group
            ? `:${item.group}${item.hidden ? ":hidden" : ""}`
            : "") +
          (item.kind === "thread" && item.folderRow ? `:${item.folderRow}` : "") +
          (item.kind === "group" && item.collapsed ? ":collapsed" : ""),
    )
    .join("\n");
}

export function selectedScopeItem(
  items: readonly string[],
  projectKeys: ReadonlyArray<string>,
  environmentIds: ReadonlyArray<EnvironmentId>,
): string | null {
  if (projectKeys.length > 1 || environmentIds.length > 1) return null;
  const environmentId = environmentIds[0];
  const value =
    projectKeys[0] ?? (environmentId === undefined ? "all" : `machine:${environmentId}`);
  return items.includes(value) ? value : items.includes("all") ? "all" : null;
}
