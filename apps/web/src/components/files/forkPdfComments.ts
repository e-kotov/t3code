import type { ReviewCommentContext } from "~/reviewCommentContext";

/** Each in-app PDF page carries its 1-based number so a selection can name its pages. */
export const PDF_PAGE_ATTRIBUTE = "data-pdf-page";

export interface PdfTextSelection {
  readonly text: string;
  readonly startPage: number;
  readonly endPage: number;
}

function pageOf(node: Node): number | null {
  const element = node instanceof Element ? node : node.parentElement;
  const text = element?.closest("[data-pdf-text-layer]");
  const page = text?.parentElement?.closest(`[${PDF_PAGE_ATTRIBUTE}]`);
  const value = Number(page?.getAttribute(PDF_PAGE_ATTRIBUTE));
  return Number.isInteger(value) && value > 0 ? value : null;
}

/**
 * The text a reader selected across pdf.js text layers. Spans are positioned absolutely, so the
 * line breaks pdf.js marks with `br` and the page boundaries become spaces, not glued words.
 */
export function capturePdfTextSelection(
  root: HTMLElement,
  selection: Selection | null,
): PdfTextSelection | null {
  if (selection === null || selection.isCollapsed || selection.rangeCount !== 1) return null;
  const range = selection.getRangeAt(0);
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) return null;
  const startPage = pageOf(range.startContainer);
  const endPage = pageOf(range.endContainer);
  if (startPage === null || endPage === null) return null;

  const parts: string[] = [];
  for (const layer of root.querySelectorAll<HTMLElement>("[data-pdf-text-layer]")) {
    if (!range.intersectsNode(layer)) continue;
    const show = NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT;
    const walker = layer.ownerDocument.createTreeWalker(layer, show);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!range.intersectsNode(node)) continue;
      if (node instanceof HTMLBRElement) parts.push("\n");
      if (node.nodeType !== Node.TEXT_NODE) continue;
      const value = node.nodeValue ?? "";
      const start = node === range.startContainer ? range.startOffset : 0;
      const end = node === range.endContainer ? range.endOffset : value.length;
      parts.push(value.slice(start, end));
    }
    parts.push("\n");
  }
  const text = parts.join("").replace(/\s+/g, " ").trim();
  return text ? { text, startPage, endPage: Math.max(startPage, endPage) } : null;
}

export function pdfPageRangeLabel(startPage: number, endPage: number): string {
  // English on purpose: the label is stored in the record sent to the agent.
  return startPage === endPage ? `page ${startPage}` : `pages ${startPage} to ${endPage}`;
}

/** A PDF quote as a file comment: the agent receives the path, the pages and the quoted text. */
export function buildPdfReviewComment(input: {
  readonly id: string;
  readonly filePath: string;
  readonly selection: PdfTextSelection;
  readonly text: string;
}): ReviewCommentContext {
  const { startPage, endPage, text: quote } = input.selection;
  return {
    id: input.id,
    sectionId: `file-pdf:${input.filePath}`,
    // oxlint-disable-next-line t3code/no-untranslated-copy -- stored in the review comment record sent to the agent
    sectionTitle: "File comment",
    filePath: input.filePath,
    startIndex: startPage - 1,
    endIndex: endPage - 1,
    rangeLabel: pdfPageRangeLabel(startPage, endPage),
    text: input.text.trim(),
    diff: quote,
    fenceLanguage: "text",
  };
}
