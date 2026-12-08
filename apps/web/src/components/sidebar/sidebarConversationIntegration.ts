import type { EnvironmentId } from "@t3tools/contracts";
import type { SidebarListItem } from "../Sidebar.logic";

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
