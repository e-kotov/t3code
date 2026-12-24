import { ASSISTANT_CITATION_MAX_TEXT_LENGTH } from "@t3tools/contracts/assistantCitations";
import {
  createAssistantTextSelector,
  findAssistantCitationText,
  splitsSurrogatePair,
  type AssistantTextSelector,
} from "@t3tools/shared/assistantCitations";
import { renderCodexInlineDirectivesAsMarkdown } from "@t3tools/shared/codexMarkdownDirectives";
import { parseMarkdownWithMath } from "@t3tools/shared/markdownMath";
import type { MarkdownTableSelection } from "app-t3markdown";

/**
 * Assistant Markdown as the plain text every client cites against (apps/mobile's
 * `mobileCitationText`): rendered blocks and table cells joined by newlines, without markup.
 */
export interface CitationPassage {
  readonly text: string;
  /** UTF-16 offsets in the model's `text`. */
  readonly start: number;
  readonly end: number;
  readonly table?: { readonly index: number; readonly row: number; readonly column: number };
}

export interface CitationTextModel {
  readonly text: string;
  readonly passages: ReadonlyArray<CitationPassage>;
  readonly tableLines: ReadonlyArray<number>;
}

type Tree = ReturnType<typeof parseMarkdownWithMath>;
type Node = Tree | Tree["children"][number];

function renderedText(node: Node): string {
  switch (node.type) {
    case "html":
      return /^<br\s*\/?\s*>$/i.test(node.value) ? "\n" : "";
    case "definition":
    case "image":
    case "imageReference":
      return "";
    case "break":
      return "\n";
    case "inlineMath":
      return `\\(${node.value.trim()}\\)`;
    case "math":
      return `\\[\n${node.value.trim()}\n\\]`;
    case "code":
      if (node.lang === "mermaid") return "";
      return node.lang === "math" ? `\\[\n${node.value.trim()}\n\\]` : node.value;
    default:
      if ("value" in node) return node.value;
      if ("children" in node) return node.children.map(renderedText).join("");
      return "";
  }
}

export function buildCitationTextModel(markdown: string): CitationTextModel {
  const tree = parseMarkdownWithMath(renderCodexInlineDirectivesAsMarkdown(markdown));
  let text = "";
  const tableLines: number[] = [];
  const passages: CitationPassage[] = [];

  function emit(rendered: string, table?: CitationPassage["table"]) {
    if (rendered.length === 0) return;
    if (text.length > 0) text += "\n";
    const start = text.length;
    text += rendered;
    passages.push({ text: rendered, start, end: text.length, ...(table && { table }) });
  }

  function visit(node: Node) {
    switch (node.type) {
      case "root":
      case "blockquote":
      case "list":
      case "listItem":
      case "footnoteDefinition":
        node.children.forEach(visit);
        break;
      case "table": {
        const index = tableLines.length;
        tableLines.push(node.position?.start.line ?? 0);
        node.children.forEach((row, rowIndex) => {
          row.children.forEach((cell, column) => {
            emit(renderedText(cell), { index, row: rowIndex, column });
          });
        });
        break;
      }
      default:
        emit(renderedText(node));
    }
  }

  visit(tree);
  return { text, passages, tableLines };
}

/** Lifts a table index from one native view to the enclosing message. */
export function tableSelectionInMessage(
  markdown: string,
  part: string,
  linesBeforePart: number,
  selection: MarkdownTableSelection,
): MarkdownTableSelection | null {
  const local = buildCitationTextModel(part);
  const line = local.tableLines[selection.tableIndex];
  if (local.tableLines.length !== selection.tableCount || line === undefined || line === 0)
    return null;
  const full = buildCitationTextModel(markdown);
  const tableIndex = full.tableLines.indexOf(linesBeforePart + line);
  return tableIndex < 0 ? null : { ...selection, tableIndex, tableCount: full.tableLines.length };
}

export function citationSelectorForTableCell(
  markdown: string,
  selection: MarkdownTableSelection,
): AssistantTextSelector | null {
  const model = buildCitationTextModel(markdown);
  if (model.tableLines.length !== selection.tableCount) return null;
  const first = model.passages.find(
    ({ table }) =>
      table?.index === selection.tableIndex &&
      table.row === selection.row &&
      table.column === selection.column,
  );
  if (
    first === undefined ||
    !Number.isSafeInteger(selection.start) ||
    !Number.isSafeInteger(selection.end) ||
    selection.start < 0 ||
    selection.start >= first.text.length ||
    selection.end > selection.cellText.length
  ) {
    return null;
  }
  // Android sends the complete touched cells in reading order, with offsets relative
  // to the first one. Verify the entire span so an edit in a middle cell fails closed.
  const end = first.start + selection.end;
  const last = model.passages.find((passage) => passage.start < end && end <= passage.end);
  if (
    last?.table?.index !== selection.tableIndex ||
    model.text.slice(first.start, last.end) !== selection.cellText
  ) {
    return null;
  }
  return citationTextSelector(model, first.start + selection.start, end);
}

/** A selector for `[start, end)` of `model.text`, or null when the range cannot be quoted. */
export function citationTextSelector(
  model: CitationTextModel,
  start: number,
  end: number,
): AssistantTextSelector | null {
  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    start < 0 ||
    start >= end ||
    end > model.text.length ||
    end - start > ASSISTANT_CITATION_MAX_TEXT_LENGTH ||
    splitsSurrogatePair(model.text, start) ||
    splitsSurrogatePair(model.text, end)
  ) {
    return null;
  }
  return createAssistantTextSelector(model.text, start, end);
}

/** Resolves a quote across the native Markdown views separated by standalone images. */
export function citationSelectorsByPart(
  parts: ReadonlyArray<string | null>,
  citation: AssistantTextSelector,
): ReadonlyArray<AssistantTextSelector | null> {
  const text = parts.map((part) =>
    part === null ? "" : buildCitationTextModel(part).text.replace(/\s+/g, " ").trim(),
  );
  const located = findAssistantCitationText(text.filter(Boolean).join(" "), citation);
  let offset = 0;
  return text.map((part) => {
    if (located === null || part === "") return null;
    const start = Math.max(0, located.start - offset);
    const end = Math.min(part.length, located.end - offset);
    offset += part.length + 1;
    return start < end ? createAssistantTextSelector(part, start, end) : null;
  });
}
