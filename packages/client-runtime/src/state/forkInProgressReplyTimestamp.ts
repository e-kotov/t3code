import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { OrchestrationV2ThreadProjection } from "@t3tools/contracts/orchestrationV2";
import * as DateTime from "effect/DateTime";
import * as Atom from "effect/reactivity/Atom";

import type { ThreadFeedEntry } from "../work-log/threadFeed.ts";
import { parseThreadKey, threadKey } from "./entities.ts";

type VisibleTurnItems = OrchestrationV2ThreadProjection["visibleTurnItems"];

// The usual footer, with its time, waits for the run to end. Until then the latest reply that
// shows something carries the time: async replies, sent apart from the turn's answer, never do
// (as on web), and a reply still waiting for its first text leaves it on the one before.
function takesInProgressTime(
  reply: {
    readonly runId: string | null;
    readonly delivery?: "async" | undefined;
    readonly text: string;
    readonly textOmitted?: true | undefined;
    readonly attachments?: ReadonlyArray<unknown> | undefined;
  },
  unsettledRunId: string,
): boolean {
  return (
    reply.runId === unsettledRunId &&
    reply.delivery !== "async" &&
    (reply.textOmitted === true ||
      reply.text.trim().length > 0 ||
      (reply.attachments?.length ?? 0) > 0)
  );
}

/** The reply that shows the in-progress time, from a feed whose messages are live. */
export function forkInProgressReplyId(
  feed: ReadonlyArray<ThreadFeedEntry>,
  unsettledRunId: string | null,
): string | null {
  if (unsettledRunId === null) return null;
  const entry = feed.findLast((candidate) => {
    if (candidate.type !== "message" || candidate.message.role !== "assistant") return false;
    const item = candidate.message.projectedItem?.item;
    const delivery = item?.type === "assistant_message" ? item.delivery : undefined;
    return takesInProgressTime({ ...candidate.message, delivery }, unsettledRunId);
  });
  return entry?.type === "message" ? entry.message.id : null;
}

/** The turn item that shows the in-progress time, from live visible turn items. */
export function forkInProgressReplyItemId(
  items: VisibleTurnItems,
  unsettledRunId: string | null,
): string | null {
  if (unsettledRunId === null) return null;
  const shown = items.findLast(
    ({ item }) => item.type === "assistant_message" && takesInProgressTime(item, unsettledRunId),
  );
  return shown?.item.id ?? null;
}

/** Whether a timeline row may carry the in-progress time; the live pick decides which does. */
export function forkMayShowInProgressReplyTime(
  message: { readonly role: string; readonly runId: string | null } | null,
  unsettledRunId: string | null,
): boolean {
  return (
    message?.role === "assistant" && unsettledRunId !== null && message.runId === unsettledRunId
  );
}

/** The live pick, for timelines that hold rows while only text streams. */
export function createForkInProgressReplyAtoms(
  visibleTurnItemsAtom: (ref: ScopedThreadRef) => Atom.Atom<VisibleTurnItems>,
) {
  const family = Atom.family((key: string) => {
    const separator = key.lastIndexOf("\u0000");
    const ref = parseThreadKey(key.slice(0, separator));
    const runId = key.slice(separator + 1);
    return Atom.make((get) =>
      forkInProgressReplyItemId(get(visibleTurnItemsAtom(ref)), runId),
    ).pipe(Atom.setIdleTTL(0), Atom.withLabel(`fork-in-progress-reply:${key}`));
  });
  return (ref: ScopedThreadRef, runId: string) => family(`${threadKey(ref)}\u0000${runId}`);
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

export {
  createForkReplyTimingAtoms,
  formatForkReplyTiming,
  forkReplyTimingDescription,
} from "./forkReplyTiming.ts";
