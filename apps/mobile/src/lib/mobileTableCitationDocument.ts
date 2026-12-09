export type MobileTableCitationRun = {
  readonly text: string;
  readonly styles?: ReadonlyArray<"emphasis" | "strong" | "delete" | "code">;
  readonly linkId?: number;
};

export type MobileTableCitationCell = {
  readonly text: string;
  readonly start: number;
  readonly end: number;
  readonly align?: "left" | "center" | "right";
  readonly runs?: ReadonlyArray<MobileTableCitationRun>;
};

type TableColors = {
  readonly text?: string;
  readonly background?: string;
  readonly border?: string;
  readonly header?: string;
  readonly highlight?: string;
};

const MAX_HEIGHT = 32_000;
const MAX_MESSAGE_LENGTH = 2_048;
const MAX_NATIVE_SELECTION_LENGTH = 16_000;

export type MobileTableCitationMessage =
  | { readonly kind: "height"; readonly height: number }
  | {
      readonly kind: "selection";
      readonly requestId: number;
      readonly start: number;
      readonly end: number;
    }
  | {
      readonly kind: "highlight";
      readonly requestId: number;
      readonly top: number;
      readonly bottom: number;
    }
  | { readonly kind: "selection-missing" | "highlight-missing"; readonly requestId: number }
  | { readonly kind: "link"; readonly linkId: number };

const safeIndex = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

export function readMobileTableCitationMessage(
  data: string,
  token: string,
  textLength: number,
): MobileTableCitationMessage | null {
  if (data.length > MAX_MESSAGE_LENGTH) return null;
  let payload: unknown;
  try {
    payload = JSON.parse(data);
  } catch {
    return null;
  }
  if (
    typeof payload !== "object" ||
    payload === null ||
    !("token" in payload) ||
    payload.token !== token ||
    !("kind" in payload)
  ) {
    return null;
  }
  if (
    payload.kind === "height" &&
    "height" in payload &&
    safeIndex(payload.height) &&
    payload.height > 0 &&
    payload.height <= MAX_HEIGHT
  ) {
    return { kind: payload.kind, height: payload.height };
  }
  if (payload.kind === "link" && "linkId" in payload && safeIndex(payload.linkId)) {
    return { kind: payload.kind, linkId: payload.linkId };
  }
  if (!("requestId" in payload) || !safeIndex(payload.requestId) || payload.requestId === 0)
    return null;
  const { requestId } = payload;
  if (payload.kind === "selection-missing" || payload.kind === "highlight-missing") {
    return { kind: payload.kind, requestId };
  }
  if (
    payload.kind === "selection" &&
    "start" in payload &&
    "end" in payload &&
    safeIndex(payload.start) &&
    safeIndex(payload.end) &&
    payload.start < payload.end &&
    payload.end <= textLength
  ) {
    return { kind: payload.kind, requestId, start: payload.start, end: payload.end };
  }
  if (
    payload.kind === "highlight" &&
    "top" in payload &&
    "bottom" in payload &&
    typeof payload.top === "number" &&
    typeof payload.bottom === "number" &&
    Number.isFinite(payload.top) &&
    Number.isFinite(payload.bottom) &&
    Math.abs(payload.top) <= MAX_HEIGHT &&
    Math.abs(payload.bottom) <= MAX_HEIGHT &&
    payload.bottom > payload.top
  ) {
    return { kind: payload.kind, requestId, top: payload.top, bottom: payload.bottom };
  }
  return null;
}

function escapeText(text: string): string {
  return text.replace(/[&<>\r]/g, (char) => {
    switch (char) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      default:
        return "&#13;";
    }
  });
}

function safeColor(value: string | undefined, fallback: string): string {
  return value &&
    (/^#[0-9a-f]{3,8}$/i.test(value) ||
      /^(?:rgba?|hsla?|oklch)\([0-9.,% +\-/]+\)$/i.test(value) ||
      value === "transparent")
    ? value
    : fallback;
}

function wrapRun(run: MobileTableCitationRun): string {
  let html = escapeText(run.text);
  for (const style of run.styles ?? []) {
    const tag =
      style === "emphasis"
        ? "em"
        : style === "strong"
          ? "strong"
          : style === "delete"
            ? "del"
            : "code";
    html = `<${tag}>${html}</${tag}>`;
  }
  return safeIndex(run.linkId) ? `<a href="#" data-t3-link="${run.linkId}">${html}</a>` : html;
}

function cellHtml(cell: MobileTableCitationCell, header: boolean): string {
  const tag = header ? "th" : "td";
  const align = cell.align === "right" ? "right" : cell.align === "center" ? "center" : "left";
  const offsets =
    safeIndex(cell.start) && safeIndex(cell.end) && cell.end - cell.start === cell.text.length
      ? ` data-start="${cell.start}" data-end="${cell.end}"`
      : "";
  const content =
    cell.runs?.map((run) => run.text).join("") === cell.text
      ? cell.runs.map(wrapRun).join("")
      : escapeText(cell.text);
  return `<${tag} class="${align}"${header ? ' scope="col"' : ""}${offsets} dir="auto">${content}</${tag}>`;
}

// This static program runs inside the local WebView, not in React Native's JS runtime.
const tableScript = String.raw`
const scroll = document.getElementById("scroll");
const content = document.getElementById("content");
const table = document.querySelector("table");
const marks = document.getElementById("marks");
const chunks = [];
for (const cell of table.querySelectorAll("[data-start]")) {
  let start = Number(cell.dataset.start);
  const end = Number(cell.dataset.end);
  if (cell.textContent.length !== end - start) continue;
  const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
  for (let node; (node = walker.nextNode());) {
    if (!node.length) continue;
    chunks.push({node, start, end: start + node.length});
    start += node.length;
  }
}

function post(message) {
  window.ReactNativeWebView?.postMessage(JSON.stringify({...message, token}));
}

function readSelection() {
  const selected = window.getSelection();
  if (!selected || selected.rangeCount !== 1 || selected.isCollapsed) return null;
  const nativeText = selected.toString();
  if (!nativeText.trim()) return null;
  const range = selected.getRangeAt(0);
  if (!table.contains(range.startContainer) || !table.contains(range.endContainer)) return null;
  let first = null;
  let last = null;
  for (const chunk of chunks) {
    if (range.comparePoint(chunk.node, 0) > 0) break;
    if (range.comparePoint(chunk.node, chunk.node.length) < 0) continue;
    const start = range.startContainer === chunk.node ? range.startOffset : 0;
    const end = range.endContainer === chunk.node ? range.endOffset : chunk.node.length;
    if (start >= end) continue;
    first ??= chunk.start + start;
    last = chunk.start + end;
  }
  return first === null || last === null ? null : {start: first, end: last, nativeText};
}

let lastSelection = null;
function storeSelection() {
  const current = readSelection();
  if (current) lastSelection = {...current, at: Date.now()};
}
document.addEventListener("selectionchange", storeSelection);
document.addEventListener("pointerdown", () => { lastSelection = null; }, {passive: true});

window.__t3MobileTableCapture = (requestId, nativeText) => {
  const live = readSelection();
  // Android finishes the native action mode after firing the menu event, clearing the range.
  // Match that event's text before using a cached range; a new pointer gesture invalidates it.
  const selected = live?.nativeText === nativeText ? live :
    !live && lastSelection?.nativeText === nativeText && Date.now() - lastSelection.at < 5000
      ? lastSelection : null;
  lastSelection = null;
  if (selected) {
    post({kind: "selection", requestId, start: selected.start, end: selected.end});
  } else {
    post({kind: "selection-missing", requestId});
  }
};

let highlight = null;
let previousRequest = 0;
function paint(reveal) {
  marks.replaceChildren();
  if (!highlight) return;
  const {requestId, start, end} = highlight;
  const rects = [];
  for (const chunk of chunks) {
    if (chunk.start >= end) break;
    if (chunk.end <= start) continue;
    const range = document.createRange();
    range.setStart(chunk.node, Math.max(start - chunk.start, 0));
    range.setEnd(chunk.node, Math.min(end, chunk.end) - chunk.start);
    for (const rect of range.getClientRects()) {
      if (rect.height > 0 && rect.width > 0) rects.push(rect);
    }
  }
  const first = rects[0];
  if (!first) {
    if (reveal) post({kind: "highlight-missing", requestId});
    return;
  }
  const origin = content.getBoundingClientRect();
  const fragment = document.createDocumentFragment();
  for (const rect of rects) {
    const mark = document.createElement("i");
    mark.style.left = rect.left - origin.left + "px";
    mark.style.top = rect.top - origin.top + "px";
    mark.style.width = rect.width + "px";
    mark.style.height = rect.height + "px";
    fragment.append(mark);
  }
  marks.append(fragment);
  if (!reveal) return;
  const viewport = scroll.getBoundingClientRect();
  if (first.left < viewport.left || first.right > viewport.right) {
    scroll.scrollLeft += first.left - viewport.left - 8;
  }
  post({kind: "highlight", requestId, top: first.top,
    bottom: Math.max(...rects.map(rect => rect.bottom))});
}

window.__t3MobileTableHighlight = (requestId, start, end) => {
  if (requestId < previousRequest) return;
  previousRequest = requestId;
  highlight = start < end ? {requestId, start, end} : null;
  paint(highlight !== null);
};

document.addEventListener("click", event => {
  const anchor = event.target instanceof Element && event.target.closest("[data-t3-link]");
  if (!anchor) return;
  event.preventDefault();
  if (window.getSelection()?.isCollapsed === false) return;
  post({kind: "link", linkId: Number(anchor.dataset.t3Link)});
});

let lastHeight = 0;
function layout() {
  const height = Math.min(maxHeight, Math.max(1, Math.ceil(scroll.getBoundingClientRect().height)));
  if (height !== lastHeight) {
    lastHeight = height;
    post({kind: "height", height});
  }
  paint(false);
}
if (typeof ResizeObserver === "function") new ResizeObserver(layout).observe(content);
window.addEventListener("load", layout, {once: true});
layout();
`;

export function buildMobileTableCitationDocument({
  rows,
  token,
  colors = {},
  fontSize,
  lineHeight,
}: {
  readonly rows: ReadonlyArray<ReadonlyArray<MobileTableCitationCell>>;
  readonly token: string;
  readonly colors?: TableColors;
  readonly fontSize?: number;
  readonly lineHeight?: number;
}): string {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(token)) throw new Error("Invalid mobile table bridge token");
  const size = fontSize !== undefined && fontSize >= 8 && fontSize <= 60 ? fontSize : 16;
  const leading =
    lineHeight !== undefined && lineHeight >= size && lineHeight <= 100
      ? `${lineHeight}px`
      : "1.45";
  const header = (rows[0] ?? []).map((cell) => cellHtml(cell, true)).join("");
  const body = rows
    .slice(1)
    .map((row) => `<tr>${row.map((cell) => cellHtml(cell, false)).join("")}</tr>`)
    .join("");
  return `<!doctype html>
<html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${token}'; style-src 'nonce-${token}'; base-uri 'none'; form-action 'none'">
<style nonce="${token}">
html,body{margin:0;padding:0;background:${safeColor(colors.background, "transparent")};color:${safeColor(colors.text, "#222")};font:${size}px/${leading} -apple-system,BlinkMacSystemFont,system-ui,sans-serif}
#scroll{overflow-x:auto;scrollbar-width:thin}
#content{position:relative;width:max-content;min-width:100%}
table{width:100%;border-spacing:0;border-collapse:collapse}
th,td{border:1px solid ${safeColor(colors.border, "#ccc")};max-width:28rem;min-width:2ch;padding:.45em .65em;white-space:pre-wrap;overflow-wrap:anywhere;vertical-align:top}
th{background:${safeColor(colors.header, "#8882")};font-weight:600}
.left{text-align:left}.center{text-align:center}.right{text-align:right}
a{color:inherit;text-decoration:underline}
#marks{position:absolute;inset:0;pointer-events:none}
#marks i{position:absolute;background:${safeColor(colors.highlight, "#ffa60055")};border-radius:2px}
</style></head>
<body><div id="scroll"><div id="content"><table><thead><tr>${header}</tr></thead><tbody>${body}</tbody></table><div id="marks" aria-hidden="true"></div></div></div>
<script nonce="${token}">const token=${JSON.stringify(token)},maxHeight=${MAX_HEIGHT};${tableScript}</script>
</body></html>`;
}

export function mobileTableCitationSelectionScript(requestId: number, nativeText: string): string {
  return `window.__t3MobileTableCapture?.(${JSON.stringify(requestId)},${JSON.stringify(nativeText.slice(0, MAX_NATIVE_SELECTION_LENGTH))});true;`;
}

export function mobileTableCitationHighlightScript(
  requestId: number,
  start: number,
  end: number,
): string {
  return `window.__t3MobileTableHighlight?.(${JSON.stringify(requestId)},${JSON.stringify(start)},${JSON.stringify(end)});true;`;
}
