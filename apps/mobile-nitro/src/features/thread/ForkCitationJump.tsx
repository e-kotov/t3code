import type { AssistantCitation, ScopedThreadRef } from "@t3tools/contracts";
import { msg } from "gt-i18n";
import { useEffect, useMemo, useSyncExternalStore } from "react";

import { m } from "../../i18n/messages.ts";
import { activeNavigationRouteAtom, openAppLink } from "../../navigation/rootNavigation.ts";
import { appAtomRegistry } from "../../state/registry.ts";
import { useTheme } from "../../ui/theme.ts";
import { alert } from "../../ui/uikit.ts";
import { openAssistantCitationSheet } from "./AssistantCitationSheet.tsx";
import {
  citationJumpForMessage,
  citationJumpForThread,
  createCitationJumpStore,
} from "./forkCitationJump.ts";

const REVEAL_MS = 4_000;
const MISSING_MS = 8_000;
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

/** The timeline row a pending jump keeps in view; pass it to the thread's List as `anchorItem`. */
export function useCitationJumpAnchor(threadRef: ScopedThreadRef) {
  const jump = useSyncExternalStore(store.subscribe, () =>
    citationJumpForThread(store.read(), threadRef.environmentId, threadRef.threadId),
  );
  const messageId = jump?.citation.messageId;
  return useMemo(
    () =>
      messageId === undefined
        ? undefined
        : { type: "assistant-message" as const, key: messageId, alignment: 0.2 },
    [messageId],
  );
}

/**
 * A tint for the assistant message a jump targets, from when its row draws until it fades. The
 * native Markdown views have no inline highlight, so the whole message is marked.
 */
export function useCitedMessageStyle(threadRef: ScopedThreadRef, messageId: string) {
  const theme = useTheme();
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
  const active = jump !== null;
  return useMemo(
    () => (active ? { background: `${theme.primary}26`, cornerRadius: 12 } : undefined),
    [active, theme.primary],
  );
}
