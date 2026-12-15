import { useAtomValue } from "@effect/atom-react";
import { parseThreadKey, threadKey } from "@t3tools/client-runtime/state/entities";
import type { ScopedThreadRef } from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";
import { Atom } from "effect/reactivity";
import { useMessages } from "gt-react";
import { use } from "react";

import { environmentThreadDetails } from "../../state/threads";
import { formatChatTimestampTooltip, formatDayAwareTimestamp } from "../../timestampFormat";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { TimelineRowCtx, type TimelineRow } from "./timelineRowContext";

const EMPTY_UPDATED_AT_ATOM = Atom.make<string | null>(null).pipe(
  Atom.withLabel("fork-in-progress-reply-updated-at:empty"),
);

// The timeline row holds a streaming reply's updatedAt, so read the live item like its text.
// The label shows minutes, so flooring keeps each streamed chunk from re-rendering it.
const liveReplyUpdatedAtAtomFamily = Atom.family((key: string) => {
  const separator = key.lastIndexOf("\u0000");
  const ref = parseThreadKey(key.slice(0, separator));
  const itemId = key.slice(separator + 1);
  return Atom.make((get) => {
    const item = get(environmentThreadDetails.visibleTurnItemsAtom(ref)).find(
      (visibleItem) => visibleItem.item.id === itemId,
    )?.item;
    return item?.type === "assistant_message"
      ? `${DateTime.formatIso(item.updatedAt).slice(0, 16)}:00.000Z`
      : null;
  }).pipe(Atom.setIdleTTL(0), Atom.withLabel(`fork-in-progress-reply-updated-at:${key}`));
});

function useLiveReplyUpdatedAt(ref: ScopedThreadRef | null, itemId: string | undefined) {
  return useAtomValue(
    ref === null || itemId === undefined
      ? EMPTY_UPDATED_AT_ATOM
      : liveReplyUpdatedAtAtomFamily(`${threadKey(ref)}\u0000${itemId}`),
  );
}

export function ForkInProgressReplyTimestamp({
  row,
}: {
  row: Extract<TimelineRow, { kind: "message" }>;
}) {
  const ctx = use(TimelineRowCtx);
  const m = useMessages();
  const liveUpdatedAt = useLiveReplyUpdatedAt(
    row.message.streaming ? ctx.threadRef : null,
    row.projectedItem?.item.id,
  );
  const updatedAt = liveUpdatedAt ?? row.message.updatedAt;

  return (
    <div className="mt-1.5 flex items-center text-xs tabular-nums opacity-0 transition-opacity duration-200 pointer-coarse:opacity-100 focus-within:opacity-100 group-hover/assistant:opacity-100"
    >
      <SharedTooltipTrigger
        render={<p className="text-muted-foreground text-xs tabular-nums" />}
        label={formatChatTimestampTooltip(updatedAt, ctx.timestampFormat, m)}
      >
        {formatDayAwareTimestamp(updatedAt, ctx.timestampFormat, undefined, undefined, m)}
      </SharedTooltipTrigger>
    </div>
  );
}
