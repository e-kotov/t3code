import { useEffect, useEffectEvent } from "react";

import { eventDocument } from "~/lib/ownerWindow";
import { getClientSettings } from "~/hooks/useSettings";
import { createCitationCommentInput } from "~/lib/forkCitationCommentInput";

export type FileCommentInput = ReturnType<typeof createCitationCommentInput>;

type RangeEndpoints = Pick<
  AbstractRange,
  "startContainer" | "startOffset" | "endContainer" | "endOffset"
>;

export function fileCommentSelection(shadowRoot?: ShadowRoot): RangeEndpoints | null {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount !== 1) return null;
  let range: AbstractRange | undefined;
  if (shadowRoot && typeof selection.getComposedRanges === "function") {
    [range] = selection.getComposedRanges({ shadowRoots: [shadowRoot] });
  } else {
    range = selection.getRangeAt(0);
  }
  if (!range || range.collapsed) return null;
  const { startContainer, startOffset, endContainer, endOffset } = range;
  return { startContainer, startOffset, endContainer, endOffset };
}

type FileCommentAction = {
  readonly range: RangeEndpoints;
  readonly shadowRoot?: ShadowRoot | undefined;
  readonly begin: (input: FileCommentInput) => void;
};

const surfaces = new Map<HTMLElement, () => FileCommentAction | null>();
let pending:
  | { surface: HTMLElement; input: FileCommentInput; transfer: AbortController }
  | undefined;

function releasePendingInput() {
  pending?.transfer.abort();
  pending?.input.release();
  pending = undefined;
}

export function useTypeToFileComment(
  surface: HTMLElement | null,
  selectionAction: () => FileCommentAction | null,
) {
  const readAction = useEffectEvent(selectionAction);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- registers the live selection in the window input router
  useEffect(() => {
    if (!surface) return;
    surfaces.set(surface, readAction);
    return () => {
      surfaces.delete(surface);
      if (pending?.surface === surface) releasePendingInput();
    };
  }, [surface]);
}

function sameRange(a: RangeEndpoints, b: RangeEndpoints) {
  return (
    a.startContainer === b.startContainer &&
    a.startOffset === b.startOffset &&
    a.endContainer === b.endContainer &&
    a.endOffset === b.endOffset
  );
}

function isBlocked(surface: HTMLElement, layers: NodeListOf<Element>) {
  if (!surface.isConnected || surface.closest("[inert], [hidden]")) return true;
  return Array.from(layers).some(
    (layer) => !layer.matches('[data-slot="sheet-popup"]') || !layer.contains(surface),
  );
}

function consume(event: Event) {
  event.preventDefault();
  event.stopPropagation();
  return true;
}

export function routeFileCommentInput(
  event: Event,
  text: string | null,
  layerSelector: string,
  editableSelector: string,
  interactiveSelector: string,
) {
  if (
    // This router still uses the main document’s file viewer selection and pending editor.
    eventDocument(event) !== document ||
    surfaces.size === 0 ||
    event.defaultPrevented ||
    getClientSettings().typingWithSelection !== "cite"
  )
    return false;
  const path = event.composedPath().filter((target) => target instanceof Element);
  if (path.some((target) => target.closest(interactiveSelector))) return false;
  const editor = path.map((target) => target.closest(editableSelector)).find(Boolean);

  let layers: NodeListOf<Element> | undefined;
  const blocked = (surface: HTMLElement) =>
    isBlocked(surface, (layers ??= document.querySelectorAll(layerSelector)));
  if (pending) {
    if (!pending.input.pending) releasePendingInput();
    else if (!editor && !blocked(pending.surface) && window.getSelection()?.isCollapsed) {
      if (text !== null) {
        pending.input.append(text);
        return consume(event);
      }
      if (
        event instanceof KeyboardEvent &&
        ["Backspace", "Delete", "Escape", "Enter"].includes(event.key)
      ) {
        if (event.key === "Backspace") pending.input.backspace();
        if (event.key === "Escape") {
          pending.input.cancel();
          releasePendingInput();
        }
        return consume(event);
      }
    }
  }
  if (text === null) return false;

  for (const [surface, readAction] of surfaces) {
    if (surface.ownerDocument !== document) continue;
    const action = readAction();
    if (
      !action ||
      (path[0] && !path.includes(surface) && !path[0].contains(surface)) ||
      blocked(surface)
    )
      continue;
    const currentRange = fileCommentSelection(action.shadowRoot);
    if (!currentRange || !sameRange(action.range, currentRange)) continue;
    // Only the directly selected Pierre editing host can yield a key to its own comment.
    if (
      editor &&
      (!action.shadowRoot ||
        editor.getRootNode() !== action.shadowRoot ||
        !editor.matches("[contenteditable]") ||
        !editor.contains(currentRange.startContainer) ||
        !editor.contains(currentRange.endContainer))
    )
      continue;

    const input = createCitationCommentInput(text);
    releasePendingInput();
    const transfer = new AbortController();
    pending = { surface, input, transfer };
    surface.ownerDocument.addEventListener("focusin", releasePendingInput, {
      capture: true,
      signal: transfer.signal,
    });
    surface.ownerDocument.addEventListener("pointerdown", releasePendingInput, {
      capture: true,
      signal: transfer.signal,
    });
    action.begin(input);
    return consume(event);
  }
  return false;
}
