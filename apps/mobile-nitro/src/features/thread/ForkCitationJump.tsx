import { runAtomCommand } from "@t3tools/client-runtime/state/runtime";
import {
  type ThreadFeedEntry,
  type ThreadFeedLatestRun,
  type ThreadFeedFoldDisplay,
  messageFoldRunId,
  threadFeedEntryMatchesSource,
} from "@t3tools/client-runtime/work-log/thread-feed";
import type { AssistantCitation } from "@t3tools/contracts/assistantCitations";
import type { MessageId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { msg } from "gt-i18n";
import { useEffect, useSyncExternalStore } from "react";

import { m } from "../../i18n/messages.ts";
import { activeNavigationRouteAtom, openAppLink } from "../../navigation/rootNavigation.ts";
import { appAtomRegistry } from "../../state/registry.ts";
import { environmentThreadDetails, threadEnvironment } from "../../state/threads.ts";
import { alert } from "../../ui/uikit.ts";
import { openAssistantCitationSheet } from "./AssistantCitationSheet.tsx";
import {
  beginCitationPassage,
  citationJumpForMessage,
  citationJumpForThread,
  createCitationJumpStore,
  loadCitationHistory,
} from "./forkCitationJump.ts";
import type { RunFoldExpansionController } from "./runFoldExpansion.ts";

const REVEAL_MS = 4_000;
const MISSING_MS = 20_000;
const store = createCitationJumpStore();

/** Opens the cited message's thread, scrolls to the message and marks it for a moment. */
export function openCitedPassage(citation: AssistantCitation): void {
  const active = appAtomRegistry.get(activeNavigationRouteAtom).threadRef;
  const jump = beginCitationPassage(store, citation, active, (target) =>
    openAppLink({ kind: "thread", ...target }),
  );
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
    latestRun: ThreadFeedLatestRun | null,
    display: ThreadFeedFoldDisplay,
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
      const runId = messageFoldRunId(feed, messageId, presented, latestRun, display);
      const fold = presented.find((entry) => entry.type === "run-fold" && entry.runId === runId);
      if (fold?.type === "run-fold" && !folds.getState().expandedRuns.has(fold.runId)) {
        folds.toggle(fold.runId, fold.deferredWorkItemIds);
      }
    } else if (canLoad && attemptedLoad !== id) {
      attemptedLoad = id;
      void loadCitationHistory({
        active: () => store.read()?.id === id && !store.read()?.seen,
        remaining: () => {
          const rows = appAtomRegistry.get(
            environmentThreadDetails.timelineVisibleTurnItemsAtom(threadRef),
          );
          if (
            rows.some(
              ({ item }) =>
                String(item.id) === messageId ||
                ("messageId" in item && item.messageId === messageId),
            )
          ) {
            return null;
          }
          const history = appAtomRegistry.get(environmentThreadDetails.historyAtom(threadRef));
          const deferred = rows
            .filter(({ item }) => item.deferredWork?.deferredTurn === true)
            .map(({ sourceItemId }) => sourceItemId);
          return history.historyCursor === null && deferred.length === 0
            ? null
            : JSON.stringify([history.historyCursor, deferred]);
        },
        load: async () => {
          const result = await runAtomCommand(
            appAtomRegistry,
            threadEnvironment.loadEarlierHistory,
            {
              environmentId: threadRef.environmentId,
              input: { threadId: threadRef.threadId, throughEntryId: messageId },
            },
            { reportFailure: false },
          );
          if (result._tag !== "Success") return "stop";
          const status = result.value._tag;
          return status === "loaded" || status === "busy" ? status : "stop";
        },
      }).then((result) => {
        if (result === "busy" && attemptedLoad === id) attemptedLoad = undefined;
      });
    }
  };
}

export function useCitedMessage(threadRef: ScopedThreadRef, messageId: string) {
  const jump = useSyncExternalStore(store.subscribe, () =>
    citationJumpForMessage(store.read(), threadRef.environmentId, threadRef.threadId, messageId),
  );
  const pendingId = jump !== null && !jump.seen ? jump.id : null;
  useEffect(() => {
    if (pendingId === null) return;
    store.markSeen(pendingId);
    setTimeout(() => store.finish(pendingId), REVEAL_MS);
  }, [pendingId]);
  return jump?.citation;
}
