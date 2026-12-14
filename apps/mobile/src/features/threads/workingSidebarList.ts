import { orderWorkingSections } from "@t3tools/client-runtime/state/working-sidebar-view";
import type { ThreadListRowItem, ThreadListThreadRow } from "./threadList";

type WorkingSidebarListItem = ThreadListRowItem & {
  readonly workingDivider?: boolean;
  readonly workingMain?: boolean;
};

export function hasWorkingDivider(item: ThreadListThreadRow): boolean {
  return "workingDivider" in item && item.workingDivider === true;
}

export function arrangeWorkingSidebarList(
  items: readonly ThreadListRowItem[],
  workingFirst: boolean,
): readonly ThreadListRowItem[] {
  const start = items.findIndex((item) => item.type === "list-working-shelf");
  if (!workingFirst || start < 0) return items;
  let end = start + 1;
  while (items[end]?.type === "list-thread" || items[end]?.type === "list-group") end += 1;
  let insertion = 0;
  let pinnedGroup: string | undefined;
  for (const item of items) {
    if (
      item.type === "list-group"
        ? item.heading.section !== "pinned"
        : item.type !== "list-pending" &&
          !(
            item.type === "list-thread" &&
            (item.item.pinned ||
              (pinnedGroup === item.item.thread.group?.id && pinnedGroup !== undefined))
          )
    )
      break;
    if (item.type === "list-group") pinnedGroup = item.heading.group.id;
    else if (item.type !== "list-thread" || item.item.thread.group?.id !== pinnedGroup)
      pinnedGroup = undefined;
    insertion += 1;
  }
  const main: WorkingSidebarListItem[] = items
    .slice(insertion, start)
    .map((item) =>
      item.type === "list-thread" || item.type === "list-group"
        ? { ...item, workingMain: true }
        : item,
    );
  const [first, ...rest] = main;
  return [
    ...items.slice(0, insertion),
    ...orderWorkingSections<WorkingSidebarListItem>(
      first?.type === "list-thread" ? [{ ...first, workingDivider: true }, ...rest] : main,
      items.slice(start, end),
      workingFirst,
    ),
    ...items.slice(end),
  ];
}

export function placeWorkingMainDivider<T extends { readonly type: string }>(
  items: readonly T[],
): T[] {
  let placed = false;
  return items.map((item) => {
    if (
      item.type !== "list-thread" ||
      !("workingMain" in item) ||
      item.workingMain !== true ||
      !("key" in item) ||
      typeof item.key !== "string"
    )
      return item;
    const first = !placed;
    placed = true;
    return { ...item, key: first ? `${item.key}:after-working` : item.key, workingDivider: first };
  });
}
