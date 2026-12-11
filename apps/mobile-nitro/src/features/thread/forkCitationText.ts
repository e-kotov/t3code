import { ASSISTANT_CITATION_MAX_TEXT_LENGTH } from "@t3tools/contracts";
import {
  createAssistantTextSelector,
  splitsSurrogatePair,
  type AssistantTextSelector,
} from "@t3tools/shared/assistantCitations";
import { markdownMathRanges } from "@t3tools/shared/markdownMath";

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
}

interface Leaf {
  readonly text: string;
  readonly table?: CitationPassage["table"];
}

interface Context {
  readonly leaves: Leaf[];
  readonly definitions: ReadonlySet<string>;
  tables: number;
}

const FENCE_OPEN = /^( {0,3})(`{3,}|~{3,})(.*)$/;
const ATX = /^ {0,3}(#{1,6})(?=[ \t]|$)(.*)$/;
const THEMATIC = /^ {0,3}(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/;
const QUOTE = /^ {0,3}> ?/;
const LIST_ITEM = /^( {0,3})([-+*]|\d{1,9}[.)])([ \t]+|$)/;
const SETEXT = /^ {0,3}(?:=+|-+)[ \t]*$/;
const TABLE_DELIMITER = /^[ \t]*\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$/;
const DEFINITION = /^ {0,3}\[((?:\\.|[^\\\]])+)\]:[ \t]*(?:<[^>\n]*>|\S+)/;
const HTML_BLOCK =
  /^ {0,3}(?:<!--|<\/?(?:address|article|aside|blockquote|details|dialog|div|dl|fieldset|figure|footer|form|h[1-6]|header|hr|li|main|nav|ol|p|pre|script|section|style|summary|table|tbody|td|th|thead|tr|ul)(?=[\s/>]|$))/i;
const HTML_ANY_BLOCK = /^ {0,3}<\/?[A-Za-z][A-Za-z0-9-]*(?:\s[^<>]*)?\/?>[ \t]*$/;
const TASK_MARKER = /^\[[ xX]\][ \t]+(?=\S)/;
const AUTOLINK = /^<([A-Za-z][A-Za-z0-9+.-]{1,31}:[^\s<>]*|[^\s<>@]+@[^\s<>]+)>/;
const INLINE_HTML =
  /^(?:<!--[\s\S]*?-->|<\/?[A-Za-z][A-Za-z0-9-]*(?:\s(?:[^<>"']|"[^"]*"|'[^']*')*)?\/?>)/;
const BREAK_TAG = /^<br\s*\/?\s*>$/i;
const ENTITY = /^&(#\d{1,7}|#[xX][0-9a-fA-F]{1,6}|[A-Za-z][A-Za-z0-9]{1,31});/;
const NAMED_ENTITIES: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  copy: "©",
  reg: "®",
  hellip: "…",
  mdash: "—",
  ndash: "–",
};
const ASCII_PUNCTUATION = /^[!-/:-@[-`{-~]$/;

const isBlank = (text: string) => text.trim().length === 0;
const isSpace = (char: string | undefined) => char === undefined || /\s/.test(char);
const isPunctuation = (char: string | undefined) =>
  char !== undefined && /[\p{P}\p{S}]/u.test(char);
const normalizeLabel = (label: string) => label.trim().replace(/\s+/g, " ").toLowerCase();

function columns(text: string): number {
  let column = 0;
  for (const char of text) {
    if (char === " ") column += 1;
    else if (char === "\t") column += 4 - (column % 4);
    else break;
  }
  return column;
}

/** Drops up to `width` columns of leading indentation. */
function dedent(line: string, width: number): string {
  let column = 0;
  let index = 0;
  while (index < line.length && column < width) {
    const char = line[index];
    if (char === " ") column += 1;
    else if (char === "\t") column += 4 - (column % 4);
    else break;
    index += 1;
  }
  return line.slice(index);
}

function tableCells(line: string): string[] {
  const cells: string[] = [];
  const text = line.replace(/^[ \t]*\|?/, "");
  let cellStart = 0;
  for (let index = 0; index <= text.length; index += 1) {
    const char = text[index];
    if (char === "\\") {
      index += 1;
      continue;
    }
    if (char === "|" || index === text.length) {
      const cell = text.slice(cellStart, index).trim();
      if (index < text.length || cell.length > 0) cells.push(cell);
      cellStart = index + 1;
    }
  }
  return cells;
}

function startsTable(lines: ReadonlyArray<string>, index: number): boolean {
  const header = lines[index];
  const delimiter = lines[index + 1];
  if (header === undefined || delimiter === undefined) return false;
  if (!header.includes("|") || !TABLE_DELIMITER.test(delimiter)) return false;
  if (!delimiter.includes("|") && !header.trim().startsWith("|")) return false;
  return tableCells(header).length === tableCells(delimiter).length;
}

/** A list interrupts a paragraph only with content, and an ordered one only from 1. */
function startsInterruptingList(text: string): boolean {
  const match = LIST_ITEM.exec(text);
  if (match === null || match[3] === "") return false;
  return /^\d/.test(match[2]!) ? /^0*1[.)]$/.test(match[2]!) : true;
}

function interruptsParagraph(lines: ReadonlyArray<string>, index: number): boolean {
  const text = lines[index]!;
  return (
    isBlank(text) ||
    ATX.test(text) ||
    FENCE_OPEN.test(text) ||
    QUOTE.test(text) ||
    THEMATIC.test(text) ||
    HTML_BLOCK.test(text) ||
    startsInterruptingList(text) ||
    startsTable(lines, index)
  );
}

/** A paragraph's lines as one inline string: soft and hard breaks both render as a newline. */
function inlineSource(lines: ReadonlyArray<string>): string {
  return lines
    .map((line, index) => {
      const content = line.trim();
      const last = index === lines.length - 1;
      return !last && content.endsWith("\\") && !content.endsWith("\\\\")
        ? content.slice(0, -1)
        : content;
    })
    .join("\n");
}

type Token =
  | { readonly t: "text"; readonly text: string }
  | { readonly t: "delim"; readonly ch: string; run: string; canOpen: boolean; canClose: boolean };

function matching(text: string, open: number, opener: string, closer: string): number {
  let depth = 0;
  for (let index = open; index < text.length; index += 1) {
    const char = text[index];
    if (char === "\\") index += 1;
    else if (char === opener) depth += 1;
    else if (char === closer) {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return -1;
}

/** Where a link or image that opens at `open` ends, or -1 when the brackets are literal. */
function linkEnd(text: string, open: number, definitions: ReadonlySet<string>): number {
  const close = matching(text, open, "[", "]");
  if (close < 0) return -1;
  const next = text[close + 1];
  if (next === "(") return matching(text, close + 1, "(", ")");
  if (next === "[") {
    const labelClose = text.indexOf("]", close + 2);
    if (labelClose < 0) return -1;
    const label = text.slice(close + 2, labelClose) || text.slice(open + 1, close);
    return definitions.has(normalizeLabel(label)) ? labelClose : -1;
  }
  return definitions.has(normalizeLabel(text.slice(open + 1, close))) ? close : -1;
}

function decodeEntity(name: string): string | null {
  const hex = name.startsWith("#x") || name.startsWith("#X");
  if (name.startsWith("#")) {
    const code = Number.parseInt(name.slice(hex ? 2 : 1), hex ? 16 : 10);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : null;
  }
  return NAMED_ENTITIES[name] ?? null;
}

/** Inline Markdown as rendered text: markup, images and HTML tags drop out, `<br>` breaks. */
function inline(text: string, definitions: ReadonlySet<string>): string {
  const tokens: Token[] = [];
  let literal = "";
  const flush = () => {
    if (literal.length > 0) tokens.push({ t: "text", text: literal });
    literal = "";
  };

  let index = 0;
  while (index < text.length) {
    const char = text[index]!;
    if (char === "\\") {
      const next = text[index + 1];
      const escaped = next !== undefined && ASCII_PUNCTUATION.test(next);
      literal += escaped ? next : char;
      index += escaped ? 2 : 1;
      continue;
    }
    if (char === "`") {
      const run = /^`+/.exec(text.slice(index))![0].length;
      const fence = "`".repeat(run);
      let close = text.indexOf(fence, index + run);
      while (close >= 0 && text[close + run] === "`") {
        close = text.indexOf(fence, close + /^`+/.exec(text.slice(close))![0].length);
      }
      if (close < 0) {
        literal += fence;
        index += run;
        continue;
      }
      let content = text.slice(index + run, close).replace(/\n/g, " ");
      if (content.startsWith(" ") && content.endsWith(" ") && content.trim()) {
        content = content.slice(1, -1);
      }
      literal += content;
      index = close + run;
      continue;
    }
    if (char === "!" && text[index + 1] === "[") {
      const end = linkEnd(text, index + 1, definitions);
      if (end >= 0) {
        index = end + 1;
        continue;
      }
    }
    if (char === "[") {
      const end = linkEnd(text, index, definitions);
      if (end >= 0) {
        literal += inline(text.slice(index + 1, matching(text, index, "[", "]")), definitions);
        index = end + 1;
        continue;
      }
    }
    if (char === "<") {
      const rest = text.slice(index);
      const autolink = AUTOLINK.exec(rest);
      if (autolink !== null) {
        literal += autolink[1];
        index += autolink[0].length;
        continue;
      }
      const html = INLINE_HTML.exec(rest);
      if (html !== null) {
        if (BREAK_TAG.test(html[0])) literal += "\n";
        index += html[0].length;
        continue;
      }
    }
    if (char === "&") {
      const entity = ENTITY.exec(text.slice(index));
      const decoded = entity === null ? null : decodeEntity(entity[1]!);
      if (entity !== null && decoded !== null) {
        literal += decoded;
        index += entity[0].length;
        continue;
      }
    }
    if (char === "*" || char === "_" || char === "~") {
      const run = new RegExp(`^\\${char}+`).exec(text.slice(index))![0];
      const before = index === 0 ? undefined : text[index - 1];
      const after = text[index + run.length];
      const left =
        !isSpace(after) && (!isPunctuation(after) || isSpace(before) || isPunctuation(before));
      const right =
        !isSpace(before) && (!isPunctuation(before) || isSpace(after) || isPunctuation(after));
      if (char === "~" && run.length > 2) {
        literal += run;
      } else {
        flush();
        tokens.push({
          t: "delim",
          ch: char,
          run,
          canOpen: char === "_" ? left && (!right || isPunctuation(before)) : left,
          canClose: char === "_" ? right && (!left || isPunctuation(after)) : right,
        });
      }
      index += run.length;
      continue;
    }
    literal += char;
    index += 1;
  }
  flush();

  // CommonMark's emphasis pass, without the rule of three: matched delimiters render nothing.
  for (let closer = 0; closer < tokens.length; closer += 1) {
    const token = tokens[closer]!;
    if (token.t !== "delim" || !token.canClose || token.run.length === 0) continue;
    let matched = false;
    for (let opener = closer - 1; opener >= 0; opener -= 1) {
      const candidate = tokens[opener]!;
      if (candidate.t !== "delim" || !candidate.canOpen || candidate.ch !== token.ch) continue;
      if (candidate.run.length === 0) continue;
      if (token.ch === "~" && candidate.run.length !== token.run.length) continue;
      const use =
        token.ch === "~" ? token.run.length : Math.min(2, candidate.run.length, token.run.length);
      candidate.run = candidate.run.slice(use);
      token.run = token.run.slice(use);
      for (let between = opener + 1; between < closer; between += 1) {
        const inner = tokens[between]!;
        if (inner.t === "delim") {
          inner.canOpen = false;
          inner.canClose = false;
        }
      }
      matched = true;
      break;
    }
    if (matched && token.run.length > 0) closer -= 1;
    else if (!matched && !token.canOpen) token.canClose = false;
  }
  return tokens.map((token) => (token.t === "text" ? token.text : token.run)).join("");
}

function emit(context: Context, text: string, table?: CitationPassage["table"]) {
  if (text.length === 0) return;
  context.leaves.push(table === undefined ? { text } : { text, table });
}

function emitInline(
  context: Context,
  lines: ReadonlyArray<string>,
  table?: CitationPassage["table"],
) {
  emit(context, inline(inlineSource(lines), context.definitions), table);
}

function parseBlocks(lines: ReadonlyArray<string>, context: Context): void {
  let index = 0;
  while (index < lines.length) {
    const text = lines[index]!;
    if (isBlank(text)) {
      index += 1;
      continue;
    }

    if (columns(text) >= 4) {
      const code: string[] = [];
      while (index < lines.length && (isBlank(lines[index]!) || columns(lines[index]!) >= 4)) {
        code.push(dedent(lines[index]!, 4));
        index += 1;
      }
      while (code.length > 0 && isBlank(code[code.length - 1]!)) code.pop();
      emit(context, code.join("\n"));
      continue;
    }

    const fence = FENCE_OPEN.exec(text);
    if (fence !== null && !(fence[2]!.startsWith("`") && fence[3]!.includes("`"))) {
      const marker = fence[2]!;
      const indent = fence[1]!.length;
      const closing = new RegExp(`^ {0,3}\\${marker[0]}{${marker.length},}[ \\t]*$`);
      const code: string[] = [];
      index += 1;
      while (index < lines.length && !closing.test(lines[index]!)) {
        code.push(dedent(lines[index]!, indent));
        index += 1;
      }
      index += 1;
      if (!/^mermaid\b/i.test(fence[3]!.trim())) emit(context, code.join("\n"));
      continue;
    }

    const heading = ATX.exec(text);
    if (heading !== null) {
      emitInline(context, [heading[2]!.replace(/(?:^|[ \t]+)#+[ \t]*$/, "")]);
      index += 1;
      continue;
    }

    if (THEMATIC.test(text)) {
      index += 1;
      continue;
    }

    if (QUOTE.test(text)) {
      const quoted: string[] = [];
      while (index < lines.length) {
        const current = lines[index]!;
        const prefix = QUOTE.exec(current);
        if (prefix !== null) {
          quoted.push(current.slice(prefix[0].length));
        } else if (
          !isBlank(current) &&
          quoted.length > 0 &&
          !isBlank(quoted[quoted.length - 1]!) &&
          !interruptsParagraph(lines, index)
        ) {
          quoted.push(current);
        } else {
          break;
        }
        index += 1;
      }
      parseBlocks(quoted, context);
      continue;
    }

    const item = LIST_ITEM.exec(text);
    if (item !== null) {
      const markerEnd = item[1]!.length + item[2]!.length;
      const spacing = item[3]!.length;
      const contentIndent = spacing === 0 || spacing > 4 ? markerEnd + 1 : markerEnd + spacing;
      const first = text.slice(markerEnd + Math.min(spacing, 4));
      const body: string[] = [first.replace(TASK_MARKER, "")];
      index += 1;
      while (index < lines.length) {
        const current = lines[index]!;
        if (isBlank(current)) {
          body.push(current);
        } else if (columns(current) >= contentIndent) {
          body.push(dedent(current, contentIndent));
        } else if (
          !isBlank(body[body.length - 1]!) &&
          !interruptsParagraph(lines, index) &&
          !LIST_ITEM.test(current)
        ) {
          body.push(current);
        } else {
          break;
        }
        index += 1;
      }
      while (body.length > 1 && isBlank(body[body.length - 1]!)) {
        body.pop();
        index -= 1;
      }
      parseBlocks(body, context);
      continue;
    }

    if (HTML_BLOCK.test(text) || HTML_ANY_BLOCK.test(text)) {
      const comment = /^ {0,3}<!--/.test(text);
      while (index < lines.length && !isBlank(lines[index]!)) {
        const done = comment && lines[index]!.includes("-->");
        index += 1;
        if (done) break;
      }
      continue;
    }

    if (startsTable(lines, index)) {
      const header = tableCells(text);
      const tableIndex = context.tables;
      context.tables += 1;
      const rows: string[][] = [header];
      index += 2;
      while (
        index < lines.length &&
        !isBlank(lines[index]!) &&
        !ATX.test(lines[index]!) &&
        !FENCE_OPEN.test(lines[index]!) &&
        !QUOTE.test(lines[index]!) &&
        !THEMATIC.test(lines[index]!) &&
        !HTML_BLOCK.test(lines[index]!)
      ) {
        rows.push(tableCells(lines[index]!));
        index += 1;
      }
      rows.forEach((cells, row) => {
        for (let column = 0; column < header.length; column += 1) {
          const cell = cells[column];
          if (cell !== undefined) emitInline(context, [cell], { index: tableIndex, row, column });
        }
      });
      continue;
    }

    const paragraph: string[] = [text];
    index += 1;
    let setext = false;
    while (index < lines.length) {
      const current = lines[index]!;
      if (SETEXT.test(current) && !isBlank(current)) {
        setext = true;
        index += 1;
        break;
      }
      if (interruptsParagraph(lines, index)) break;
      paragraph.push(current);
      index += 1;
    }
    let first = 0;
    while (!setext && first < paragraph.length && DEFINITION.test(paragraph[first]!)) first += 1;
    if (first < paragraph.length) emitInline(context, paragraph.slice(first));
  }
}

/** Formulas read as apps/mobile and desktop render them: `\(tex\)` inline, `\[tex\]` displayed. */
function withoutMath(markdown: string) {
  const formulas = markdownMathRanges(markdown);
  if (formulas.length === 0) return { prose: markdown, restore: (text: string) => text };
  let marker = "\ue000t3math";
  while (markdown.includes(marker)) marker += "_";
  let prose = "";
  let cursor = 0;
  formulas.forEach((formula, index) => {
    prose += `${markdown.slice(cursor, formula.start)}${marker}${index}\ue001`;
    cursor = formula.end;
  });
  prose += markdown.slice(cursor);
  const token = new RegExp(`${marker}(\\d+)\ue001`, "g");
  const restore = (text: string) =>
    text.replace(token, (_, index: string) => {
      const formula = formulas[Number(index)]!;
      const tex = formula.tex.trim();
      return formula.display ? `\\[\n${tex}\n\\]` : `\\(${tex}\\)`;
    });
  return { prose, restore };
}

export function buildCitationTextModel(markdown: string): CitationTextModel {
  const { prose, restore } = withoutMath(markdown);
  const lines = prose.split("\n").map((line) => line.replace(/\r$/, ""));
  const definitions = new Set<string>();
  for (const line of lines) {
    const match = DEFINITION.exec(line);
    if (match !== null) definitions.add(normalizeLabel(match[1]!));
  }
  const context: Context = { leaves: [], definitions, tables: 0 };
  parseBlocks(lines, context);
  let text = "";
  const passages: CitationPassage[] = [];
  for (const leaf of context.leaves) {
    if (text.length > 0) text += "\n";
    const start = text.length;
    const rendered = restore(leaf.text);
    text += rendered;
    const passage = { text: rendered, start, end: text.length };
    passages.push(leaf.table === undefined ? passage : { ...passage, table: leaf.table });
  }
  return { text, passages };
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
