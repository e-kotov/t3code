import type { Element as HastElement, ElementContent, Root, RootContent } from "hast";
import { toHtml } from "hast-util-to-html";

import {
  serializeCodeBlockToMarkdown,
  serializeRenderedMarkdownFragment,
} from "@t3tools/shared/markdownClipboard";
import { wordsHast, type WordsHastOptions } from "../../markdown/wordsHast";

const COPY_WORDS_OPTIONS: WordsHastOptions = {
  math: false,
  breaks: false,
  escapeHtml: false,
  insights: false,
  extensions: {},
};

const SKIPPED_HTML_TAGS = new Set(["button", "script", "style", "svg", "template"]);
const SKIPPED_CLASSES = new Set(["sr-only", "select-none"]);
const INLINE_BREAK_MARKER = "\u0002";

interface BlockquoteCopyPayloads {
  readonly markdown: string;
  readonly html: string;
  readonly plainText: string;
}

function classListOf(node: HastElement): string[] {
  const value: unknown = node.properties.className;
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === "string") return value.split(/\s+/).filter(Boolean);
  return [];
}

function isSkippedElement(node: HastElement): boolean {
  if (SKIPPED_HTML_TAGS.has(node.tagName)) return true;
  if (String(node.properties.ariaHidden) === "true") return true;
  if (node.properties.dataFootnoteBackref !== undefined) return true;
  return classListOf(node).some((name) => SKIPPED_CLASSES.has(name));
}

function isExternalLinkHref(href: string): boolean {
  return /^(?:https?:\/\/|mailto:)/i.test(href);
}

function cleanHtmlAttributes(node: HastElement): HastElement["properties"] {
  const next: HastElement["properties"] = {};
  const { properties, tagName } = node;

  if (properties.dir === "rtl") next.dir = "rtl";

  if (tagName === "a") {
    const href = typeof properties.href === "string" ? properties.href.trim() : "";
    if (isExternalLinkHref(href)) next.href = href;
  } else if (tagName === "img") {
    if (typeof properties.src === "string" && isExternalLinkHref(properties.src.trim())) {
      next.src = properties.src.trim();
    }
    if (typeof properties.alt === "string") next.alt = properties.alt;
    if (typeof properties.title === "string") next.title = properties.title;
  } else if (tagName === "ol") {
    if (properties.start !== undefined) next.start = properties.start;
  } else if (tagName === "li") {
    if (properties.value !== undefined) next.value = properties.value;
  } else if (tagName === "td" || tagName === "th") {
    if (properties.colSpan !== undefined) next.colSpan = properties.colSpan;
    if (properties.rowSpan !== undefined) next.rowSpan = properties.rowSpan;
    if (typeof properties.align === "string") next.align = properties.align;
  } else if (tagName === "input" && properties.type === "checkbox") {
    next.type = "checkbox";
    if (properties.checked) next.checked = true;
    next.disabled = true;
  }

  return next;
}

function cleanHtmlChildren(children: ReadonlyArray<RootContent>): ElementContent[] {
  const result: ElementContent[] = [];
  for (const child of children) {
    if (child.type === "text") {
      result.push(child);
      continue;
    }
    if (child.type !== "element") continue;
    if (isSkippedElement(child)) continue;

    const cleanedChildren = cleanHtmlChildren(child.children);
    const cleanedProperties = cleanHtmlAttributes(child);

    // Drop wrapper spans and internal-only anchors while keeping their readable text.
    if (child.tagName === "span" && Object.keys(cleanedProperties).length === 0) {
      result.push(...cleanedChildren);
      continue;
    }
    if (child.tagName === "a" && cleanedProperties.href === undefined) {
      result.push(...cleanedChildren);
      continue;
    }

    result.push({
      type: "element",
      tagName: child.tagName,
      properties: cleanedProperties,
      children: cleanedChildren,
    });
  }
  return result;
}

export function markdownToClipboardHtml(markdown: string): string {
  if (!markdown.trim()) return "";
  const root = wordsHast(markdown, COPY_WORDS_OPTIONS);
  const cleaned: Root = {
    type: "root",
    children: cleanHtmlChildren(root.children),
  };
  const html = toHtml(cleaned).trim();
  return html ? `<meta charset="utf-8">${html}` : "";
}

function extractRawText(children: ReadonlyArray<ElementContent>): string {
  let out = "";
  for (const child of children) {
    if (child.type === "text") {
      out += child.value;
    } else if (child.type === "element" && !isSkippedElement(child)) {
      out += child.tagName === "br" ? "\n" : extractRawText(child.children);
    }
  }
  return out;
}

function urlMatchesLabel(label: string, href: string): boolean {
  if (label === href) return true;
  let parsedHref: URL;
  try {
    parsedHref = new URL(href);
  } catch {
    return false;
  }
  const hasScheme = /^https?:\/\//i.test(label);
  if (!hasScheme && !/^[^/\s?#]+\.[^/\s?#]+/.test(label)) return false;
  let parsedLabel: URL;
  try {
    parsedLabel = new URL(hasScheme ? label : `${parsedHref.protocol}//${label}`);
  } catch {
    return false;
  }
  if (hasScheme && parsedLabel.protocol !== parsedHref.protocol) return false;
  return (
    parsedLabel.host === parsedHref.host &&
    parsedLabel.username === parsedHref.username &&
    parsedLabel.password === parsedHref.password &&
    parsedLabel.pathname === parsedHref.pathname &&
    parsedLabel.search === parsedHref.search &&
    parsedLabel.hash === parsedHref.hash
  );
}

function formatPlainLink(label: string, href: string): string {
  const cleanLabel = label.trim();
  const cleanHref = href.trim();

  if (/^https?:\/\//i.test(cleanHref)) {
    if (!cleanLabel) return cleanHref;
    if (urlMatchesLabel(cleanLabel, cleanHref)) {
      return cleanLabel;
    }
    return `${cleanLabel} (${cleanHref})`;
  }

  if (/^mailto:/i.test(cleanHref)) {
    const email = cleanHref.slice("mailto:".length);
    if (!cleanLabel || cleanLabel.toLowerCase() === email.toLowerCase()) return email;
    return `${cleanLabel} (${email})`;
  }

  return cleanLabel;
}

function renderInlinePlainText(children: ReadonlyArray<ElementContent>): string {
  let out = "";
  for (const child of children) {
    if (child.type === "text") {
      out += child.value.replace(/\r?\n/g, " ");
      continue;
    }
    if (child.type !== "element") continue;
    if (isSkippedElement(child)) continue;

    switch (child.tagName) {
      case "br":
        out += INLINE_BREAK_MARKER;
        break;
      case "input":
        break;
      case "img": {
        const alt = typeof child.properties.alt === "string" ? child.properties.alt.trim() : "";
        out += alt;
        break;
      }
      case "a": {
        const label = renderInlinePlainText(child.children);
        const href = typeof child.properties.href === "string" ? child.properties.href : "";
        out += formatPlainLink(label, href);
        break;
      }
      default:
        out += renderInlinePlainText(child.children);
        break;
    }
  }
  return out;
}

function tidyInlinePlainText(raw: string): string {
  return raw
    .split(INLINE_BREAK_MARKER)
    .map((line) => line.replace(/[ \t]{2,}/g, " ").trim())
    .join("\n")
    .trim();
}

function checkboxMarkerOf(item: HastElement): string | null {
  for (const child of item.children) {
    if (child.type !== "element") continue;
    if (child.tagName === "input" && child.properties.type === "checkbox") {
      return child.properties.checked ? "[x] " : "[ ] ";
    }
    if (child.tagName === "p") {
      const nested = checkboxMarkerOf(child);
      if (nested !== null) return nested;
    }
  }
  return null;
}

function renderTablePlainText(table: HastElement): string {
  const rows: HastElement[] = [];
  const collectRows = (nodes: ReadonlyArray<ElementContent>) => {
    for (const node of nodes) {
      if (node.type !== "element" || isSkippedElement(node)) continue;
      if (node.tagName === "tr") {
        rows.push(node);
      } else if (node.tagName === "thead" || node.tagName === "tbody" || node.tagName === "tfoot") {
        collectRows(node.children);
      }
    }
  };
  collectRows(table.children);

  return rows
    .map((row) =>
      row.children
        .filter(
          (cell): cell is HastElement =>
            cell.type === "element" && (cell.tagName === "th" || cell.tagName === "td"),
        )
        .map((cell) => tidyInlinePlainText(renderInlinePlainText(cell.children)))
        .join(" | "),
    )
    .filter((line) => line.length > 0)
    .join("\n");
}

function isBlockTag(tagName: string): boolean {
  return (
    tagName === "p" ||
    tagName === "ul" ||
    tagName === "ol" ||
    tagName === "pre" ||
    tagName === "blockquote" ||
    tagName === "table" ||
    tagName === "hr" ||
    tagName === "div" ||
    tagName === "section" ||
    tagName === "article" ||
    tagName === "details" ||
    tagName === "summary" ||
    /^h[1-6]$/.test(tagName)
  );
}

function renderListItemPlainText(item: HastElement, prefix: string, listDepth: number): string {
  const indent = "  ".repeat(listDepth);
  const continuationIndent = indent + " ".repeat(prefix.length);
  const lines: string[] = [];
  const inlineBuffer: ElementContent[] = [];
  let wroteFirst = false;

  const pushLeadOrBlock = (text: string) => {
    if (!text) return;
    if (!wroteFirst) {
      const [first, ...rest] = text.split("\n");
      lines.push(`${indent}${prefix}${first ?? ""}`);
      for (const line of rest) lines.push(`${continuationIndent}${line}`);
      wroteFirst = true;
    } else {
      for (const line of text.split("\n")) {
        lines.push(line ? `${continuationIndent}${line}` : "");
      }
    }
  };

  const flushInline = () => {
    if (inlineBuffer.length === 0) return;
    const text = tidyInlinePlainText(renderInlinePlainText(inlineBuffer));
    inlineBuffer.length = 0;
    pushLeadOrBlock(text);
  };

  for (const child of item.children) {
    if (child.type === "comment") continue;
    if (child.type === "element" && isSkippedElement(child)) continue;
    if (child.type === "element" && (child.tagName === "ul" || child.tagName === "ol")) {
      flushInline();
      const nested = renderListPlainText(child, listDepth + 1);
      if (nested) lines.push(nested);
      continue;
    }
    if (child.type === "element" && isBlockTag(child.tagName)) {
      flushInline();
      const blocks = renderBlockPlainText([child], listDepth);
      for (const block of blocks) pushLeadOrBlock(block);
      continue;
    }
    inlineBuffer.push(child);
  }

  flushInline();
  return lines.join("\n");
}

function renderListPlainText(list: HastElement, listDepth: number): string {
  const ordered = list.tagName === "ol";
  let index = ordered ? Number(list.properties.start ?? 1) || 1 : 1;
  const items: string[] = [];

  for (const child of list.children) {
    if (child.type !== "element" || child.tagName !== "li" || isSkippedElement(child)) continue;
    if (ordered && child.properties.value !== undefined) {
      const explicit = Number(child.properties.value);
      if (Number.isFinite(explicit)) index = explicit;
    }
    const checkbox = checkboxMarkerOf(child);
    const prefix = ordered ? `${index}. ` : checkbox ? `- ${checkbox}` : "- ";
    if (ordered) index += 1;
    const rendered = renderListItemPlainText(child, prefix, listDepth);
    if (rendered) items.push(rendered);
  }

  return items.join("\n");
}

function renderBlockPlainText(nodes: ReadonlyArray<RootContent>, listDepth: number): string[] {
  const blocks: string[] = [];
  const inlineBuffer: ElementContent[] = [];

  const flushInline = () => {
    if (inlineBuffer.length === 0) return;
    const text = tidyInlinePlainText(renderInlinePlainText(inlineBuffer));
    inlineBuffer.length = 0;
    if (text) blocks.push(text);
  };

  for (const node of nodes) {
    if (node.type === "text") {
      if (node.value.trim().length > 0 || inlineBuffer.length > 0) inlineBuffer.push(node);
      continue;
    }
    if (node.type !== "element") continue;
    if (isSkippedElement(node)) continue;

    if (!isBlockTag(node.tagName)) {
      inlineBuffer.push(node);
      continue;
    }

    flushInline();
    switch (node.tagName) {
      case "hr":
        break;
      case "pre": {
        const code = extractRawText(node.children).replace(/\r?\n$/, "");
        if (code.length > 0) blocks.push(code);
        break;
      }
      case "ul":
      case "ol": {
        const list = renderListPlainText(node, listDepth);
        if (list) blocks.push(list);
        break;
      }
      case "table": {
        const table = renderTablePlainText(node);
        if (table) blocks.push(table);
        break;
      }
      case "blockquote":
      case "div":
      case "section":
      case "article":
      case "details":
        blocks.push(...renderBlockPlainText(node.children, listDepth));
        break;
      default: {
        const text = tidyInlinePlainText(renderInlinePlainText(node.children));
        if (text) blocks.push(text);
        break;
      }
    }
  }

  flushInline();
  return blocks;
}

export function markdownToPlainText(markdown: string): string {
  if (!markdown.trim()) return "";
  const root = wordsHast(markdown, COPY_WORDS_OPTIONS);
  return renderBlockPlainText(root.children, 0).join("\n\n");
}

function codeBlockLanguageOf(pre: Element): string | null {
  const codeClass = pre.querySelector("code")?.getAttribute("class") ?? "";
  const classMatch = /(?:^|\s)language-([^\s]+)/.exec(codeClass);
  if (classMatch?.[1]) return classMatch[1];
  const dataLanguage = pre.closest("[data-language]")?.getAttribute("data-language")?.trim() ?? "";
  if (dataLanguage && dataLanguage !== "text") return dataLanguage;
  return null;
}

function preserveCodeFencesInClone(container: Element): void {
  for (const pre of container.querySelectorAll("pre")) {
    if (pre.closest("[data-markdown-mermaid], td, th")) continue;
    const rawCode = (pre.textContent ?? "").replace(/\r?\n$/, "");
    const fenced = serializeCodeBlockToMarkdown(rawCode, codeBlockLanguageOf(pre));
    const replacement = container.ownerDocument.createElement("div");
    replacement.setAttribute("data-markdown-copy", fenced);
    pre.replaceWith(replacement);
  }
}

export function serializeBlockquoteForCopy(blockquote: Element): BlockquoteCopyPayloads | null {
  const clone = blockquote.ownerDocument.createElement("div");
  for (const child of blockquote.childNodes) {
    if (
      child.nodeType === Node.ELEMENT_NODE &&
      ((child as Element).classList.contains("select-none") ||
        (child as Element).hasAttribute("data-thread-find-ignore"))
    ) {
      continue;
    }
    clone.appendChild(child.cloneNode(true));
  }
  // Keep code block fences so reparsing for rich HTML and plain text never treats code as prose.
  preserveCodeFencesInClone(clone);
  const markdown = serializeRenderedMarkdownFragment(clone);
  if (!markdown.trim()) return null;
  return {
    markdown,
    html: markdownToClipboardHtml(markdown),
    plainText: markdownToPlainText(markdown),
  };
}
