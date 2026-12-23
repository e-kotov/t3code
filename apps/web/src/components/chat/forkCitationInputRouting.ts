import { getClientSettings } from "~/hooks/useSettings";
import type { AssistantCitationSourceAnchor } from "~/lib/assistantTextSelection";
import { eventDocument } from "~/lib/ownerWindow";
import { isInSideChatPane } from "~/lib/sideChatPane";
import { readPastedComposerClipboard } from "../composerInlineTokenPaste";

export function isSideChatInput(event: Event): boolean {
  return (
    isInSideChatPane(event.target) ||
    isInSideChatPane(eventDocument(event).getSelection()?.anchorNode?.parentElement ?? null)
  );
}

type ActiveCite = (text: string) => AssistantCitationSourceAnchor | null;
type CitationInput = {
  cite: ActiveCite;
  pending?: AssistantCitationSourceAnchor;
};
const activeInputs = new WeakMap<Document, CitationInput>();

export function registerActiveCite(cite: ActiveCite, doc = document) {
  activeInputs.get(doc)?.pending?.commentInput?.release();
  const input: CitationInput = { cite };
  activeInputs.set(doc, input);
  return () => {
    if (activeInputs.get(doc) !== input) return;
    activeInputs.delete(doc);
    input.pending?.commentInput?.release();
  };
}

export function citeSelectionInput(event: Event, text: string): boolean {
  if (getClientSettings().typingWithSelection !== "cite") return false;
  const pendingCitation = activeInputs.get(eventDocument(event))?.pending;
  const pending = pendingCitation?.commentInput;
  if (
    pending?.pending &&
    pendingCitation?.source.isConnected &&
    eventDocument(event).getSelection()?.isCollapsed
  ) {
    pending.append(text);
    pendingCitation.initialComment = pending.text;
    event.preventDefault();
    event.stopPropagation();
    return true;
  }
  const input = activeInputs.get(eventDocument(event));
  const citation = input?.cite(text);
  if (!input || !citation) {
    if (input) delete input.pending;
    return false;
  }
  input.pending = citation;
  event.preventDefault();
  event.stopPropagation();
  return true;
}

export function handlePendingCitationKey(event: KeyboardEvent): boolean {
  const pendingCitation = activeInputs.get(eventDocument(event))?.pending;
  const pending = pendingCitation?.commentInput;
  if (
    pending?.pending &&
    pendingCitation?.source.isConnected &&
    eventDocument(event).getSelection()?.isCollapsed &&
    ["Backspace", "Delete", "Escape", "Enter"].includes(event.key)
  ) {
    if (event.key === "Backspace") pending.backspace();
    if (event.key === "Escape") pending.cancel();
    pendingCitation.initialComment = pending.text;
    event.preventDefault();
    event.stopPropagation();
    return true;
  }
  return false;
}

export function hasBlockingCitationLayer(layers: NodeListOf<Element>): boolean {
  return Array.from(layers).some(
    (layer) =>
      !activeInputs.get(layer.ownerDocument)?.pending?.commentInput?.pending ||
      !layer.querySelector("[data-citation-comment-editor]"),
  );
}

export function routeFocusPasteText(
  event: ClipboardEvent,
  fileCommentOnly: boolean,
  typeToFileComment: (event: Event, text: string) => boolean,
  shouldRedirectInputToComposer: (event: Event) => boolean,
): string | null {
  if (!event.clipboardData || event.clipboardData.files.length > 0) return null;
  if (event.defaultPrevented) return null;
  const text = event.clipboardData.getData("text/plain");
  const { context } = readPastedComposerClipboard(event.clipboardData);
  const plainText = !context?.records.length && text.length > 0;
  if (plainText && typeToFileComment(event, text)) return null;
  if (fileCommentOnly) return null;
  if (!shouldRedirectInputToComposer(event)) return null;
  if (plainText && citeSelectionInput(event, text)) return null;
  return text.length > 0 ? text : null;
}
