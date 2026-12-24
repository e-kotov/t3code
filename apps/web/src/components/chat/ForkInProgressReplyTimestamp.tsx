import { useAtomValue } from "@effect/atom-react";
import {
  createForkInProgressReplyAtoms,
  createForkLiveReplyUpdatedAtAtoms,
  createForkReplyTimingAtoms,
  formatForkReplyTiming,
  forkReplyTimingDescription,
} from "@t3tools/client-runtime/state/fork-in-progress-reply-timestamp";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { OrchestrationV2ProjectedTurnItem } from "@t3tools/contracts/orchestrationV2";
import * as Atom from "effect/reactivity/Atom";
import { useMessages } from "gt-react";
import { use } from "react";

import { environmentThreadDetails } from "../../state/threads";
import { formatChatTimestampTooltip, formatDayAwareTimestamp } from "../../timestampFormat";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { TimelineRowCtx, type TimelineRow } from "./timelineRowContext";

const EMPTY_UPDATED_AT_ATOM = Atom.make<string | null>(null).pipe(
  Atom.withLabel("fork-in-progress-reply-updated-at:empty"),
);
// Rows of a running response may each carry the time; the live items decide which one does.
const inProgressReplyAtom = createForkInProgressReplyAtoms(
  environmentThreadDetails.visibleTurnItemsAtom,
);
// The timeline row holds a streaming reply's updatedAt, so read the live item like its text.
const liveReplyUpdatedAtAtom = createForkLiveReplyUpdatedAtAtoms(
  environmentThreadDetails.visibleTurnItemsAtom,
);

function useLiveReplyUpdatedAt(ref: ScopedThreadRef | null, itemId: string | undefined) {
  return useAtomValue(
    ref === null || itemId === undefined
      ? EMPTY_UPDATED_AT_ATOM
      : liveReplyUpdatedAtAtom(ref, itemId),
  );
}

export function ForkLiveReplyTime({ row }: { row: Extract<TimelineRow, { kind: "message" }> }) {
  const ctx = use(TimelineRowCtx);
  const m = useMessages();
  const liveUpdatedAt = useLiveReplyUpdatedAt(
    row.message.streaming ? ctx.threadRef : null,
    row.projectedItem?.item.id,
  );
  const runId = row.message.runId;
  const shownItemId = useAtomValue(
    ctx.threadRef === null || !runId
      ? EMPTY_UPDATED_AT_ATOM
      : inProgressReplyAtom(ctx.threadRef, runId),
  );
  if (row.projectedItem === undefined || shownItemId !== row.projectedItem.item.id) return null;
  const updatedAt = liveUpdatedAt ?? row.message.updatedAt;

  return (
    <div className="mt-1.5 flex items-center text-xs tabular-nums opacity-0 transition-opacity duration-200 pointer-coarse:opacity-100 focus-within:opacity-100 group-hover/assistant:opacity-100">
      <SharedTooltipTrigger
        render={<p className="text-muted-foreground text-xs tabular-nums" />}
        label={formatChatTimestampTooltip(updatedAt, ctx.timestampFormat, m)}
      >
        {formatDayAwareTimestamp(updatedAt, ctx.timestampFormat, undefined, undefined, m)}
      </SharedTooltipTrigger>
    </div>
  );
}

const replyTimingAtom = createForkReplyTimingAtoms(
  environmentThreadDetails.quietThreadAtom,
  environmentThreadDetails.historyAtom,
);

export function ForkSettledReplyTime({
  updatedAt,
  projectedItem,
}: {
  updatedAt: string;
  projectedItem: OrchestrationV2ProjectedTurnItem | undefined;
}) {
  const ctx = use(TimelineRowCtx);
  const m = useMessages();
  const timing = useAtomValue(replyTimingAtom(ctx.threadRef, projectedItem));
  const tooltip = formatChatTimestampTooltip(updatedAt, ctx.timestampFormat, m);
  const description = forkReplyTimingDescription(timing, m);
  return (
    <SharedTooltipTrigger
      render={
        <p className="max-w-full shrink-0 wrap-anywhere text-muted-foreground text-xs tabular-nums" />
      }
      label={description ? `${tooltip} · ${description}` : tooltip}
    >
      {formatDayAwareTimestamp(updatedAt, ctx.timestampFormat, undefined, undefined, m)}
      {formatForkReplyTiming(timing, m)}
    </SharedTooltipTrigger>
  );
}
