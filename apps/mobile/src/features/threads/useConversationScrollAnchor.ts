import { useMemo } from "react";
import { useThreadListScrollAnchor } from "./thread-list-scroll-anchor";
import type { ThreadListV2ListItem } from "./threadListV2";
import type { ThreadListV2ShelfSpacerItem } from "./thread-list-shelf-anchor";

type Row =
  | ThreadListV2ListItem
  | ThreadListV2ShelfSpacerItem
  | { readonly type: "v2-show-more"; readonly key: string };

export function conversationAnchorRows(items: readonly Row[]): readonly Row[] {
  if (!items.some((item) => item.type === "v2-machine-header")) return items;
  const carrier = items.find((item) => item.type === "v2-thread");
  if (carrier === undefined) return items;
  // Stable machine headers are neutral boundaries, not parked shelves. Give them
  // a non-insertable pinned row shape for the upstream predicate, retaining keys.
  const neutral = {
    ...carrier,
    item: { ...carrier.item, pinned: true, snoozed: false, variant: "card" as const },
  };
  return items.map((item) =>
    item.type === "v2-machine-header" && item.section !== "snoozed" && item.section !== "settled"
      ? { ...neutral, key: JSON.stringify(["machine", item.key, item.section, item.collapsible]) }
      : item,
  );
}

export function useConversationScrollAnchor<Item extends Row>(
  items: readonly Item[],
  enabled: boolean,
  environmentId: string | null,
  projectKey: string | null,
  getListState: () => { readonly isAtStart: boolean; readonly scroll: number } | undefined,
) {
  const normalized = useMemo(() => conversationAnchorRows(items), [items]);
  const { bindContainer, maintainVisibleContentPosition } = useThreadListScrollAnchor(
    normalized,
    enabled,
    environmentId,
    projectKey,
    getListState,
  );
  return {
    bindContainer,
    maintainVisibleContentPosition: {
      ...maintainVisibleContentPosition,
      shouldRestorePosition: (item: Item, index: number, data: readonly Item[]) =>
        data === items &&
        item.type !== "v2-machine-header" &&
        maintainVisibleContentPosition.shouldRestorePosition(item, index, normalized),
    },
  };
}
