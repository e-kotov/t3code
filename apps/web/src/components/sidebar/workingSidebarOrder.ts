import { closestCenter, type CollisionDetection } from "@dnd-kit/core";
import { resolveSidebarDropTarget, type SidebarListItem } from "../Sidebar.logic";

export function arrangeWorkingSidebarItems(
  items: readonly SidebarListItem[],
  workingFirst: boolean,
): readonly SidebarListItem[] {
  if (!workingFirst) return items;
  const start = items.findIndex(
    (item) => item.kind === "marker" && item.marker === "working-header",
  );
  const target = items.findIndex(
    (item) => item.kind === "marker" && item.marker === "pinned-divider",
  );
  if (start < 0 || target < 0) return items;
  const following = items.findIndex(
    (item, index) =>
      index > start &&
      item.kind === "marker" &&
      (item.marker === "snoozed-header" || item.marker === "settled-header"),
  );
  const end = following < 0 ? items.length : following;
  return [
    ...items.slice(0, target),
    ...items.slice(start, end),
    ...items.slice(target, start),
    ...items.slice(end),
  ];
}

type CollisionArgs = Parameters<CollisionDetection>[0];

/**
 * A working-first shelf sits above the pinned divider, where upstream's detector can land on a
 * working row that drops into no pinned/active slot. Only then, prefer the closest row that
 * drops into the crossed section, as the detector did before the rewrite. Upstream's pick is
 * returned unchanged everywhere else.
 */
export function resolveWorkingFirstCollisionTarget(
  items: readonly SidebarListItem[] | undefined,
  activeId: string,
  section: "pinned" | "active" | undefined,
  nearest: string | number | undefined,
  args: CollisionArgs,
): string | number | undefined {
  if (items === undefined || section === undefined || nearest === undefined) return nearest;
  const dividerIndex = items.findIndex(
    (item) => item.kind === "marker" && item.marker === "pinned-divider",
  );
  const workingAboveDivider =
    dividerIndex >= 0 &&
    items
      .slice(0, dividerIndex)
      .some((item) => item.kind === "marker" && item.marker === "working-header");
  if (!workingAboveDivider) return nearest;
  for (const collision of closestCenter(args)) {
    if (resolveSidebarDropTarget(items, activeId, String(collision.id))?.section === section)
      return collision.id;
  }
  return nearest;
}
