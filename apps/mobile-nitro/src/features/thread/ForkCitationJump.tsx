import { runAtomCommand } from "@t3tools/client-runtime/state/runtime";
import {
  type ThreadFeedEntry,
  messageFoldRunId,
  threadFeedEntryMatchesSource,
} from "@t3tools/client-runtime/work-log/thread-feed";
import type { AssistantCitation, MessageId, ScopedThreadRef } from "@t3tools/contracts";
import { msg } from "gt-i18n";
import { useEffect, useSyncExternalStore } from "react";

import { m } from "../../i18n/messages.ts";
import { activeNavigationRouteAtom, openAppLink } from "../../navigation/rootNavigation.ts";
import { appAtomRegistry } from "../../state/registry.ts";
import { threadEnvironment } from "../../state/threads.ts";
import { alert } from "../../ui/uikit.ts";
import { openAssistantCitationSheet } from "./AssistantCitationSheet.tsx";
import {
  citationJumpForMessage,
  citationJumpForThread,
  createCitationJumpStore,
} from "./forkCitationJump.ts";
import type { RunFoldExpansionController } from "./runFoldExpansion.ts";

const REVEAL_MS = 4_000;
const MISSING_MS = 20_000;
const store = createCitationJumpStore();

/** Opens the cited message's thread, scrolls to the message and marks it for a moment. */
export function openCitedPassage(citation: AssistantCitation): void {
  const jump = store.start(citation);
  const active = appAtomRegistry.get(activeNavigationRouteAtom).threadRef;
  if (active?.environmentId !== citation.environmentId || active.threadId !== citation.threadId) {
    openAppLink({
      kind: "thread",
      environmentId: citation.environmentId,
      threadId: citation.threadId,
    });
  }
  setTimeout(() => {
    const current = store.read();
    if (current?.id !== jump.id || current.seen) return;
    store.finish(jump.id);
    alert(
      m(msg("Cited message not shown")),
      m(msg("It may be in earlier history or collapsed work. Show it, then open the quote again.")),
    );
  }, MISSING_MS);
}

/** A sent message's citation chip: its sheet offers Go to message, which reveals the message. */
export function openCitationChip(citation: AssistantCitation): void {
  openAssistantCitationSheet({ citation, onOpenThread: openCitedPassage });
}

export function useCitationJump(threadRef: ScopedThreadRef) {
  return useSyncExternalStore(store.subscribe, () =>
    citationJumpForThread(store.read(), threadRef.environmentId, threadRef.threadId),
  );
}

export function createCitationReveal(
  threadRef: ScopedThreadRef,
  folds: RunFoldExpansionController,
) {
  let attemptedLoad: number | undefined;
  return (
    id: number | undefined,
    messageId: MessageId | null,
    feed: ReadonlyArray<ThreadFeedEntry>,
    presented: ReadonlyArray<ThreadFeedEntry>,
    canLoad: boolean,
  ): (() => void) | undefined => {
    if (id === undefined || messageId === null) return;
    const row = presented.find((entry) => threadFeedEntryMatchesSource(entry, messageId));
    if (row !== undefined) {
      return () =>
        store.anchor(id, {
          type: row.type === "activity-group" ? "activity-group" : "assistant-message",
          key: row.id,
          alignment: 0.2,
        });
    }
    if (feed.some((entry) => threadFeedEntryMatchesSource(entry, messageId))) {
      const runId = messageFoldRunId(feed, messageId, presented);
      const fold = presented.find((entry) => entry.type === "run-fold" && entry.runId === runId);
      if (fold?.type === "run-fold" && !folds.getState().expandedRuns.has(fold.runId)) {
        folds.toggle(fold.runId, fold.deferredWorkItemIds);
      }
    } else if (canLoad && attemptedLoad !== id) {
      attemptedLoad = id;
      void runAtomCommand(
        appAtomRegistry,
        threadEnvironment.loadEarlierHistory,
        {
          environmentId: threadRef.environmentId,
          input: { threadId: threadRef.threadId, throughEntryId: messageId, detach: true },
        },
        { reportFailure: false },
      );
    }
  };
}

export function useCitedMessage(threadRef: ScopedThreadRef, messageId: string) {
  const jump = useSyncExternalStore(store.subscribe, () =>
    citationJumpForMessage(store.read(), threadRef.environmentId, threadRef.threadId, messageId),
  );
  const pendingId = jump !== null && !jump.seen ? jump.id : null;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- The fade starts once the cited row is on screen.
  useEffect(() => {
    if (pendingId === null) return;
    store.markSeen(pendingId);
    setTimeout(() => store.finish(pendingId), REVEAL_MS);
  }, [pendingId]);
  return jump?.citation;
}
