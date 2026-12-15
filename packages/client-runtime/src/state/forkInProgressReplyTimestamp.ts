import type { OrchestrationV2ThreadProjection, ScopedThreadRef } from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";
import { Atom } from "effect/reactivity";

import type { ThreadFeedEntry } from "../work-log/threadFeed.ts";
import { parseThreadKey, threadKey } from "./entities.ts";

type VisibleTurnItems = OrchestrationV2ThreadProjection["visibleTurnItems"];

/**
 * The latest reply of the still-running response, whose usual footer waits for the run to end.
 * Async replies, sent apart from the turn's answer, never take it, as on web.
 */
export function forkInProgressReplyId(
  feed: ReadonlyArray<ThreadFeedEntry>,
  unsettledRunId: string | null,
): string | null {
  if (unsettledRunId === null) return null;
  let replyId: string | null = null;
  for (const entry of feed) {
    if (entry.type !== "message") continue;
    const { message } = entry;
    const item = message.projectedItem?.item;
    if (message.role !== "assistant" || message.runId !== unsettledRunId) continue;
    if (item?.type === "assistant_message" && item.delivery === "async") continue;
    replyId = message.id;
  }
  return replyId;
}

// Reply times show minutes, so flooring keeps streamed chunks from re-rendering them.
function floorIsoToMinute(iso: string): string {
  return `${iso.slice(0, 16)}:00.000Z`;
}

/** A streaming reply's live updatedAt, for timelines that hold rows while only text streams. */
export function createForkLiveReplyUpdatedAtAtoms(
  visibleTurnItemsAtom: (ref: ScopedThreadRef) => Atom.Atom<VisibleTurnItems>,
) {
  const family = Atom.family((key: string) => {
    const separator = key.lastIndexOf("\u0000");
    const ref = parseThreadKey(key.slice(0, separator));
    const itemId = key.slice(separator + 1);
    return Atom.make((get) => {
      const item = get(visibleTurnItemsAtom(ref)).find(
        (visibleItem) => visibleItem.item.id === itemId,
      )?.item;
      return item?.type === "assistant_message"
        ? floorIsoToMinute(DateTime.formatIso(item.updatedAt))
        : null;
    }).pipe(Atom.setIdleTTL(0), Atom.withLabel(`fork-live-reply-updated-at:${key}`));
  });
  return (ref: ScopedThreadRef, itemId: string) => family(`${threadKey(ref)}\u0000${itemId}`);
}
