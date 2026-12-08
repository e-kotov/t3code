import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { EnvironmentId } from "@t3tools/contracts";
import {
  resolveSidebarDropTarget,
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

/** A group heading can sit above a visible follower. Only the true lead can pass its key on. */
export function resolveForkSidebarDropTarget(
  items: readonly SidebarListItem[],
  activeKey: string,
  overId: string,
  leadKey: string | undefined,
): ReturnType<typeof resolveSidebarDropTarget> {
  const target = resolveSidebarDropTarget(items, activeKey, overId);
  if (!target || target.heir === undefined || leadKey === undefined || leadKey === activeKey) {
    return target;
  }
  const { heir: _heir, ...rest } = target;
  return rest;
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
          (item.kind === "thread" && item.folderRow ? `:${item.folderRow}` : ""),
    )
    .join("\n");
}

export function selectedScopeItem<T extends { readonly value: string }>(
  items: ReadonlyArray<T>,
  projectKeys: ReadonlyArray<string>,
  environmentIds: ReadonlyArray<EnvironmentId>,
): T | null {
  if (projectKeys.length > 1 || environmentIds.length > 1) return null;
  const environmentId = environmentIds[0];
  const value =
    projectKeys[0] ?? (environmentId === undefined ? "all" : `machine:${environmentId}`);
  return (
    items.find((item) => item.value === value) ?? items.find((item) => item.value === "all") ?? null
  );
}
