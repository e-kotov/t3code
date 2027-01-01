// Code comes first so that markup quoted in it stays text.
const MARKUP = /```[\s\S]*?```|`[^`\n]*`|(<!--[\s\S]*?-->)|(<details(?=[\s/>]))|(<\/details\s*>)/gi;

// Read only the opening tag, with a bound even for malformed or huge attributes.
// A malformed tag cannot prove a block is collapsed, so leave the body untouched.
const MAX_DETAILS_TAG_CHARS = 16_384;
const isSpace = (char: string) => /[ \t\r\n\f]/.test(char);
function readTag(body: string, start: number, image = false, allowSelfClosing = image) {
  const end = Math.min(body.length, start + MAX_DETAILS_TAG_CHARS);
  let index = start;
  let open = false;
  let alt: string | undefined;
  const skipSpace = () => {
    while (index < end && isSpace(body[index]!)) index++;
  };
  while (index < end) {
    const before = index;
    skipSpace();
    if (index >= end) return undefined;
    if (body[index] === ">") return { end: index + 1, open, alt };
    if (allowSelfClosing && body[index] === "/" && body[index + 1] === ">")
      return { end: index + 2, open, alt };
    if (index === before) return undefined;
    const nameStart = index;
    while (index < end && /[^\s"'<>=/\x00]/.test(body[index]!)) index++;
    if (index === nameStart) return undefined;
    const name = body.slice(nameStart, index).toLowerCase();
    if (name === "open") open = true;
    const captureAlt = image && name === "alt" && alt === undefined;
    const nameEnd = index;
    skipSpace();
    if (body[index] !== "=") {
      if (captureAlt) alt = "";
      index = nameEnd;
      continue;
    }
    index++;
    skipSpace();
    const quote = body[index];
    if (quote === '"' || quote === "'") {
      index++;
      const valueStart = index;
      while (index < end && body[index] !== quote) index++;
      if (index >= end) return undefined;
      if (captureAlt) alt = body.slice(valueStart, index);
      index++;
    } else {
      const valueStart = index;
      while (index < end && /[^\s"'\x60=<>\x00]/.test(body[index]!)) index++;
      if (index === valueStart) return undefined;
      if (captureAlt) alt = body.slice(valueStart, index);
    }
  }
  return undefined;
}

// Skip entire quoted tags before looking for the summary, images or closing tag. A malformed
// or oversized tag leaves the collapsed block intact instead of guessing at status.
function summaryOf(details: string): string | undefined {
  const outer = readTag(details, "<details".length);
  if (!outer) return undefined;
  const tags = /<(?:!--|\/?([a-z][a-z0-9:-]*)(?=[\s/>]))/gi;
  tags.lastIndex = outer.end;
  let output = "";
  let copied: number | undefined;
  for (let match = tags.exec(details); match; match = tags.exec(details)) {
    if (match[0] === "<!--") {
      const end = details.indexOf("-->", tags.lastIndex);
      if (end === -1) return undefined;
      tags.lastIndex = end + 3;
      if (copied !== undefined) {
        output += details.slice(copied, match.index) + " ";
        copied = tags.lastIndex;
      }
      continue;
    }
    const closing = match[0].startsWith("</");
    const name = match[1]!.toLowerCase();
    const image = !closing && name === "img";
    const tag = readTag(details, tags.lastIndex, image, true);
    if (!tag) return undefined;
    if (closing && name === "summary" && !/^\s*>$/.test(details.slice(tags.lastIndex, tag.end))) {
      return undefined;
    }
    tags.lastIndex = tag.end;
    if (copied === undefined) {
      if (!closing && name === "summary") copied = tag.end;
      continue;
    }
    if (name === "summary") {
      if (!closing) return undefined;
      return (
        (output + details.slice(copied, match.index))
          .replace(/<[^>]*>|&nbsp;/g, " ")
          .replace(/\s+/g, " ")
          .trim() || "Details"
      );
    }
    output += details.slice(copied, match.index) + (image ? ` ${tag.alt ?? ""} ` : " ");
    copied = tag.end;
  }
  return copied === undefined ? "Details" : undefined;
}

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
      const tag = readTag(body, end);
      if (tag === undefined) return body;
      markup.lastIndex = tag.end;
      if (depth === 0 && tag.open) continue;
      if (depth === 0) opened = match.index;
      depth += 1;
    } else if (close !== undefined && depth > 0) {
      depth -= 1;
      if (depth > 0) continue;
      const details = body.slice(opened, end);
      const summary = summaryOf(details);
      if (summary === undefined) continue;
      const marker = `[${summary}: ${details.length} characters left out, read with fullTextCursor]`;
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
