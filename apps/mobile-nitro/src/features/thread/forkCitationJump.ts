import type { AssistantCitation } from "@t3tools/contracts";

export type CitationAnchor = {
  readonly type: "assistant-message" | "activity-group";
  readonly key: string;
  readonly alignment: number;
};

/** A request to scroll to a cited assistant message and highlight the passage there. */
export interface CitationJump {
  readonly id: number;
  readonly citation: AssistantCitation;
  readonly anchor?: CitationAnchor;
  /** Set once the cited message's row has drawn, so a missing one can be reported. */
  readonly seen: boolean;
}

export function createCitationJumpStore() {
  let next = 0;
  let current: CitationJump | null = null;
  const listeners = new Set<() => void>();
  const notify = () => {
    for (const listener of listeners) listener();
  };
  return {
    read: () => current,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    start(citation: AssistantCitation): CitationJump {
      current = { id: ++next, citation, seen: false };
      notify();
      return current;
    },
    anchor(id: number, anchor: CitationAnchor) {
      if (current?.id !== id || current.anchor?.key === anchor.key) return;
      current = { ...current, anchor };
      notify();
    },
    markSeen(id: number) {
      if (current?.id !== id || current.seen) return;
      current = { ...current, seen: true };
      notify();
    },
    finish(id: number) {
      if (current?.id !== id) return;
      current = null;
      notify();
    },
  };
}

/** The jump a thread's list anchors to, or null when it targets another thread. */
export function citationJumpForThread(
  jump: CitationJump | null,
  environmentId: string,
  threadId: string,
): CitationJump | null {
  return jump?.citation.environmentId === environmentId && jump.citation.threadId === threadId
    ? jump
    : null;
}

/** The jump a message row highlights, or null for every other row. */
export function citationJumpForMessage(
  jump: CitationJump | null,
  environmentId: string,
  threadId: string,
  messageId: string,
): CitationJump | null {
  const scoped = citationJumpForThread(jump, environmentId, threadId);
  return scoped?.citation.messageId === messageId ? scoped : null;
}
