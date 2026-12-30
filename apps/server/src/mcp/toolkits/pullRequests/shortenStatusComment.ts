// Code comes first so that markup quoted in it stays text.
const MARKUP = /```[\s\S]*?```|`[^`\n]*`|(<!--[\s\S]*?-->)|(<details(?=[\s/>]))|(<\/details\s*>)/gi;

// Read only the opening tag, with a bound even for malformed or huge attributes.
// A malformed tag cannot prove a block is collapsed, so leave the body untouched.
const MAX_DETAILS_TAG_CHARS = 16_384;
const isSpace = (char: string) => /[ \t\r\n\f]/.test(char);
function detailsTag(body: string, start: number) {
  const end = Math.min(body.length, start + MAX_DETAILS_TAG_CHARS);
  let index = start;
  let open = false;
  const skipSpace = () => {
    while (index < end && isSpace(body[index]!)) index++;
  };
  while (index < end) {
    const before = index;
    skipSpace();
    if (index >= end) return undefined;
    if (body[index] === ">") return { end: index + 1, open };
    if (index === before) return undefined;
    const nameStart = index;
    while (index < end && /[^\s"'<>=/\x00]/.test(body[index]!)) index++;
    if (index === nameStart) return undefined;
    if (body.slice(nameStart, index).toLowerCase() === "open") open = true;
    const nameEnd = index;
    skipSpace();
    if (body[index] !== "=") {
      index = nameEnd;
      continue;
    }
    index++;
    skipSpace();
    const quote = body[index];
    if (quote === '"' || quote === "'") {
      index++;
      while (index < end && body[index] !== quote) index++;
      if (index >= end) return undefined;
      index++;
    } else {
      const valueStart = index;
      while (index < end && /[^\s"'\x60=<>\x00]/.test(body[index]!)) index++;
      if (index === valueStart) return undefined;
    }
  }
  return undefined;
}

const summaryOf = (details: string) =>
  /<summary\b[^>]*>([\s\S]*?)<\/summary\s*>/i
    .exec(details)?.[1]
    ?.replace(/<!--[\s\S]*?-->/g, " ")
    // An icon's alt text can be the only thing that says "failed".
    .replace(/<img\b[^>]*\balt="([^"]*)"[^>]*>/gi, " $1 ")
    .replace(/<[^>]*>|&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim() || "Details";

/** About what the cursor for the full text adds to the result. */
const MIN_SAVED_CHARS = 100;

/**
 * Leaves out what the comment's author kept out of the first view: HTML comments, and the inside
 * of a collapsed `<details>`. Each block keeps its summary and says how much is missing.
 */
export function shortenStatusComment(body: string): string {
  let short = "";
  let copied = 0;
  let depth = 0;
  let opened = 0;
  const markup = new RegExp(MARKUP);
  for (let match = markup.exec(body); match; match = markup.exec(body)) {
    const [text, comment, open, close] = match;
    const end = match.index + text.length;
    if (open !== undefined) {
      const tag = detailsTag(body, end);
      if (tag === undefined) return body;
      markup.lastIndex = tag.end;
      if (depth === 0 && tag.open) continue;
      if (depth === 0) opened = match.index;
      depth += 1;
    } else if (close !== undefined && depth > 0) {
      depth -= 1;
      if (depth > 0) continue;
      const details = body.slice(opened, end);
      const marker = `[${summaryOf(details)}: ${details.length} characters left out, read with fullTextCursor]`;
      if (marker.length >= details.length) continue;
      short += body.slice(copied, opened) + marker;
      copied = end;
    } else if (comment !== undefined && depth === 0) {
      short += body.slice(copied, match.index);
      copied = end;
    }
  }
  short = (short + body.slice(copied)).replace(/\n{3,}/g, "\n\n").trim();
  return body.length - short.length < MIN_SAVED_CHARS ? body : short;
}
