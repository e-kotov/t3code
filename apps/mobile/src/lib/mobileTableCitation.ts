import {
  createAssistantTextSelector,
  findAssistantCitationText,
  splitsSurrogatePair,
  type AssistantTextSelector,
} from "@t3tools/shared/assistantCitations";
import type { PhrasingContent, Table } from "mdast";
import { mobileCitationSegments, mobileCitationText } from "./assistantCitationSelection";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import { markdownMathRanges } from "@t3tools/shared/markdownMath";
import { remarkKeepWindowsProsePaths } from "@t3tools/shared/markdownWindowsPaths";
import { splitLeadingBom } from "./markdownDocument";
import type {
  MobileTableCitationCell,
  MobileTableCitationRun,
} from "./mobileTableCitationDocument";

export interface MobileTableCitation {
  readonly path: string;
  readonly offset: number;
  readonly endOffset: number;
  readonly source: string;
  readonly text: string;
  readonly replyStart: number;
  readonly rows: readonly (readonly MobileTableCitationCell[])[];
  readonly links: readonly string[];
}

interface MobileTableCitationModel {
  readonly text: string;
  readonly tables: readonly MobileTableCitation[];
}

type Style = NonNullable<MobileTableCitationRun["styles"]>[number];
// Keep table positions in the authored string. Native preprocessing can add or remove markup.
const tableParser = unified().use(remarkParse).use(remarkGfm).use(remarkKeepWindowsProsePaths);

function tableFormat(
  table: Table,
  references: ReadonlyMap<string, string>,
): Pick<MobileTableCitation, "text" | "rows" | "links"> | null {
  const links: string[] = [];
  function runs(
    nodes: readonly PhrasingContent[],
    styles: readonly Style[] = [],
    linkId?: number,
  ): MobileTableCitationRun[] | null {
    const result: MobileTableCitationRun[] = [];
    const append = (text: string, extra?: Style) => {
      if (text.length > 0) {
        result.push({
          text,
          styles: extra ? [...styles, extra] : styles,
          ...(linkId === undefined ? {} : { linkId }),
        });
      }
    };
    for (const node of nodes) {
      switch (node.type) {
        case "text":
          append(node.value);
          break;
        case "inlineCode":
          append(node.value, "code");
          break;
        case "break":
          append("\n");
          break;
        case "html":
          if (!/^<br\s*\/?\s*>$/i.test(node.value)) return null;
          append("\n");
          break;
        case "strong":
        case "emphasis":
        case "delete": {
          const nested = runs(node.children, [...styles, node.type], linkId);
          if (!nested) return null;
          result.push(...nested);
          break;
        }
        case "link":
        case "linkReference": {
          const url = node.type === "link" ? node.url : references.get(node.identifier);
          if (!url) return null;
          const index = links.push(url) - 1;
          const nested = runs(node.children, styles, index);
          if (!nested) return null;
          result.push(...nested);
          break;
        }
        default:
          // Keep the original renderer for content this inline table cannot faithfully display.
          return null;
      }
    }
    return result;
  }

  let text = "";
  const rows: MobileTableCitationCell[][] = [];
  for (const row of table.children) {
    const cells: MobileTableCitationCell[] = [];
    for (const [index, cell] of row.children.entries()) {
      const cellRuns = runs(cell.children);
      if (!cellRuns) return null;
      const value = cellRuns.map((part) => part.text).join("");
      if (text && value) text += "\n";
      const start = text.length;
      text += value;
      const align = table.align?.[index];
      cells.push({
        text: value,
        start,
        end: text.length,
        runs: cellRuns,
        ...(align ? { align } : {}),
      });
    }
    rows.push(cells);
  }
  return text.trim() ? { text, rows, links } : null;
}

export function buildMobileTableCitationModel(markdown: string): MobileTableCitationModel | null {
  if (!markdown.includes("|")) return null;
  const segments = mobileCitationSegments(markdown).filter((entry) => entry.text.trim());
  const tables: MobileTableCitation[] = [];
  let replyStart = 0;
  for (const segment of segments) {
    const [, source] = splitLeadingBom(segment.markdown);
    const tree = tableParser.parse(source);
    const refs = new Map(
      tree.children.flatMap((node) =>
        node.type === "definition" ? [[node.identifier, node.url] as const] : [],
      ),
    );
    for (const node of tree.children) {
      if (node.type !== "table") continue;
      const offset = node.position?.start.offset;
      const endOffset = node.position?.end.offset;
      if (offset === undefined || endOffset === undefined) continue;
      if (markdownMathRanges(source.slice(offset, endOffset)).length > 0) continue;
      const model = tableFormat(node, refs);
      if (!model) continue;
      const before = mobileCitationText(source.slice(0, offset));
      const start = before.length ? before.length + 1 : 0;
      // Do not infer identity by searching for text: other cells and other tables may repeat it.
      if (
        (before.length > 0 && !segment.text.startsWith(before + "\n")) ||
        segment.text.slice(start, start + model.text.length) !== model.text ||
        !["", "\n"].includes(segment.text.charAt(start + model.text.length))
      ) {
        continue;
      }
      tables.push({
        ...model,
        path: segment.path,
        offset,
        endOffset,
        source: source.slice(offset, endOffset),
        replyStart: replyStart + start,
      });
    }
    replyStart += segment.text.length + 1;
  }
  return tables.length
    ? { text: segments.map((segment) => segment.text).join("\n"), tables }
    : null;
}

export function mobileTableCitationSelector(
  model: MobileTableCitationModel,
  table: MobileTableCitation,
  start: number,
  end: number,
): AssistantTextSelector | null {
  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    start < 0 ||
    start >= end ||
    end > table.text.length ||
    splitsSurrogatePair(table.text, start) ||
    splitsSurrogatePair(table.text, end)
  ) {
    return null;
  }
  return createAssistantTextSelector(model.text, table.replyStart + start, table.replyStart + end);
}

function rawOffset(text: string, normalizedOffset: number): number {
  let offset = 0;
  for (const match of text.matchAll(/\s+|\S+/g)) {
    const whitespace = /\s/.test(match[0][0]!);
    const length = whitespace ? 1 : match[0].length;
    if (normalizedOffset <= offset + length) {
      return (
        match.index +
        (whitespace && normalizedOffset > offset ? match[0].length : normalizedOffset - offset)
      );
    }
    offset += length;
  }
  return text.length;
}

export function locateMobileTableCitation(
  model: MobileTableCitationModel | null,
  selector: AssistantTextSelector,
): { table: MobileTableCitation; start: number; end: number } | null {
  if (!model) return null;
  const match = findAssistantCitationText(model.text, selector);
  if (!match) return null;
  const start = rawOffset(model.text, match.start);
  const end = rawOffset(model.text, match.end);
  const table = model.tables.find(
    (entry) => start >= entry.replyStart && end <= entry.replyStart + entry.text.length,
  );
  return table ? { table, start: start - table.replyStart, end: end - table.replyStart } : null;
}
