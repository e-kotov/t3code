import { setMarkdownTaskChecked } from "@t3tools/shared/markdownTaskEdits";
import { countThreadSearchOccurrences } from "@t3tools/shared/threadSearch";
import type { Element, Nodes } from "hast";
import { expect, it } from "vite-plus/test";

import { renderedMarkdownText } from "./ChunkedMarkdown";
import { findMarkdownFragment, type MarkdownPiece, markdownPieces } from "./markdownPieces";
import { wordsBlocks } from "~/markdown/wordsHast";

const shownText = (markdown: string, windowsDrivePaths?: boolean) =>
  markdownPieces(markdown, false)
    .map((piece) =>
      renderedMarkdownText(piece.tree, { cwd: "/repo", dir: "/repo", windowsDrivePaths }),
    )
    .join("\0");

const count = (markdown: string, query: string) =>
  countThreadSearchOccurrences(shownText(markdown), query);

it("reuses the rendered tree for Find only when a piece has no math", () => {
  const plain = markdownPieces("A paragraph without math.", true)[0]!;
  expect(plain.findTree).toBe(plain.tree);
  const formula = markdownPieces("The formula is $x^2$.", true)[0]!;
  expect(formula.findTree).not.toBe(formula.tree);
  expect(formula.findTree).toBe(formula.findTree);
});

it("counts a phrase across repeated spaces in a block, but not across two blocks", () => {
  expect(count("Please deploy  Café today", "deploy Café")).toBe(1);
  expect(count("deploy\n\nCafé", "deploy Café")).toBe(0);
});

it("skips the footnotes label that only screen readers get", () => {
  const markdown = "Release notes are out.[^1]\n\n[^1]: Footnotes live here.";
  expect(count(markdown, "notes")).toBe(2);
  expect(count(markdown, "Footnotes")).toBe(1);
});

it("searches a descriptive file link's label, not its hidden filename", () => {
  const markdown = "[Get the `notes.ts` packet](/repo/cases.zip) and [notes.ts](/repo/notes.ts)";
  expect(shownText(markdown)).toBe("Get the notes.ts packet and notes.ts");
  expect(shownText("[Get ![the manifest](./manifest.json)](/repo/cases.zip)")).toBe(
    "Get the manifest",
  );
});

it("does not give a visible file chip a suffix because a linked image shares its basename", () => {
  expect(
    shownText(
      "[![manifest](./left/manifest.json)](https://example.test) and [manifest.json](./right/manifest.json)",
    ),
  ).toBe("manifest and manifest.json");
  expect(
    shownText(
      "[![](./left/manifest.json)](https://example.test) and [manifest.json](./right/manifest.json)",
    ),
  ).toBe("manifest.json and manifest.json");
  expect(
    shownText("![manifest](./left/manifest.json) and [manifest.json](./right/manifest.json)"),
  ).toContain("manifest.json · repo/right");
});

it.each([
  {
    name: "inline",
    markdown: "See `C:\\ci\\src\\app.ts`, `c:\\x\\app.ts` and `src/app.ts`.",
    windowsDrivePaths: false,
    text: "See C:\\ci\\src\\app.ts, c:\\x\\app.ts and app.ts.",
  },
  {
    name: "inline",
    markdown: "See `C:\\ci\\src\\app.ts`, `c:\\x\\app.ts` and `src/app.ts`.",
    windowsDrivePaths: true,
    text: "See app.ts · ci/src, app.ts · c:/x and app.ts · repo/src.",
  },
  {
    name: "prose",
    markdown: "See C:\\ci\\src\\app.ts, c:\\x\\app.ts and `src/app.ts`.",
    windowsDrivePaths: false,
    text: "See C:\\ci\\src\\app.ts, c:\\x\\app.ts and app.ts.",
  },
  {
    name: "prose",
    markdown: "See C:\\ci\\src\\app.ts, c:\\x\\app.ts and `src/app.ts`.",
    windowsDrivePaths: true,
    text: "See app.ts · ci/src, app.ts · c:/x and app.ts · repo/src.",
  },
  {
    name: "explicit link",
    markdown: "See [C:\\ci\\src\\app.ts](file:///C:/ci/src/app.ts) and `src/app.ts`.",
    windowsDrivePaths: false,
    text: "See app.ts · ci/src and app.ts · repo/src.",
  },
])(
  "handles $name drive paths when windowsDrivePaths is $windowsDrivePaths",
  ({ markdown, windowsDrivePaths, text }) => {
    expect(shownText(markdown, windowsDrivePaths)).toBe(text);
  },
);

it("refreshes the same piece's cached find text when host path capabilities change", () => {
  const tree = markdownPieces(
    "See `C:\\ci\\src\\app.ts`, `c:\\x\\app.ts` and `src/app.ts`.",
    false,
  )[0]!.tree;
  const base = { cwd: "/repo", dir: "/repo" };
  expect(renderedMarkdownText(tree, { ...base, windowsDrivePaths: false })).toBe(
    "See C:\\ci\\src\\app.ts, c:\\x\\app.ts and app.ts.",
  );
  expect(renderedMarkdownText(tree, { ...base, windowsDrivePaths: true })).toBe(
    "See app.ts · ci/src, app.ts · c:/x and app.ts · repo/src.",
  );
  expect(renderedMarkdownText(tree, { ...base, windowsDrivePaths: false })).toBe(
    "See C:\\ci\\src\\app.ts, c:\\x\\app.ts and app.ts.",
  );
});

const elements = (node: Nodes): Element[] =>
  node.type === "element"
    ? [node, ...node.children.flatMap(elements)]
    : node.type === "root"
      ? node.children.flatMap(elements)
      : [];
const find = (pieces: readonly MarkdownPiece[], matches: (node: Element) => boolean) =>
  pieces.flatMap((piece, index) =>
    elements(piece.tree)
      .filter(matches)
      .map((node) => ({ index, piece, node })),
  );
const filler = `${"Words. ".repeat(1200)}\n\n`;

it("defers Find math normalization for split Markdown wrappers without moving pieces", () => {
  const formula = String.raw`The set is $\{x\}$.`;
  const markdown = `<div id="top">\n\n${filler}${formula}\n\n${filler}## End\n\n</div>`;
  const pieces = markdownPieces(markdown, true);
  expect(pieces.length).toBeGreaterThan(1);
  const { blocks, hast } = wordsBlocks(markdown, true);
  const mathText = (tree: Nodes) =>
    elements(tree)
      .map((node) => node.properties.dataThreadFindMath)
      .filter((value): value is string => typeof value === "string");
  const expected = mathText(hast(0, blocks.length, true));
  expect(expected).toHaveLength(1);
  const mathPieces = pieces.filter((piece) => mathText(piece.tree).length > 0);
  expect(mathPieces).toHaveLength(1);
  expect(mathText(mathPieces[0]!.tree)).not.toEqual(expected);
  expect(pieces.filter((piece) => mathText(piece.tree).length === 0).length).toBeGreaterThan(0);
  for (const piece of pieces) {
    const before = { source: piece.source, start: piece.start, ids: piece.ids };
    const tree = piece.tree;
    const findTree = piece.findTree;
    if (mathText(tree).length > 0) {
      expect(findTree).not.toBe(tree);
      expect(mathText(findTree)).toEqual(expected);
    } else {
      expect(findTree).toBe(tree);
    }
    expect(piece.findTree).toBe(findTree);
    expect(piece.tree).toBe(tree);
    expect(elements(findTree).map((node) => node.position)).toEqual(
      elements(tree).map((node) => node.position),
    );
    expect({ source: piece.source, start: piece.start, ids: piece.ids }).toEqual(before);
  }
});

it("resolves references, footnotes and repeated headings across the pieces of a file", () => {
  const pieces = markdownPieces(
    `# Setup\n\nSee [the docs][docs] and a note[^a].\n\n${filler}# Setup\n\nAgain[^a].\n\n${filler}[docs]: https://example.com/docs\n[^a]: Details.\n`,
    false,
  );
  const last = pieces.length - 1;
  expect(last).toBeGreaterThan(2);
  expect(find(pieces, (node) => node.properties.href === "https://example.com/docs")).toHaveLength(
    1,
  );
  expect(findMarkdownFragment(pieces, "#setup")).toEqual({ index: 0, id: "setup" });
  const second = findMarkdownFragment(pieces, "#setup-1")!;
  expect(second.id).toBe("setup-1");
  expect(second.index).toBeGreaterThan(0);
  expect(findMarkdownFragment(pieces, "#user-content-fn-1")?.index).toBe(last);
  expect(findMarkdownFragment(pieces, "#user-content-fnref-1")?.index).toBe(0);
  expect(findMarkdownFragment(pieces, "#user-content-fnref-1-2")).toEqual({
    index: second.index,
    id: "user-content-fnref-1-2",
  });
  expect(findMarkdownFragment(pieces, "#missing")).toBeNull();
});

it("prefers the id a link names over an earlier one that only an older link form matches", () => {
  const pieces = markdownPieces(
    `# Deployment\n\n${filler}# User Content Deployment\n\n<a id="#topic">Topic</a>`,
    false,
  );
  expect(findMarkdownFragment(pieces, "#user-content-deployment")).toEqual({
    index: pieces.length - 1,
    id: "user-content-deployment",
  });
  expect(findMarkdownFragment(pieces, "#%23topic")?.id).toBe("#topic");
  expect(
    findMarkdownFragment(markdownPieces("# Deployment", false), "#user-content-deployment"),
  ).toEqual({ index: 0, id: "deployment" });
});

it("checks the task that was clicked, in any piece and in a footnote", () => {
  const file = `---\ntitle: Plan\n---\n\n- [ ] one\n\n${filler}Text[^a].\n\n> - [ ] two\n\n[^a]: Note\n\n    - [ ] three\n\n${filler}`;
  const boxes = find(markdownPieces(file, false), (node) => node.tagName === "input");
  expect(boxes.map(({ index }) => index > 0)).toEqual([false, true, true]);
  for (const [at, task] of ["one", "two", "three"].entries()) {
    const { piece, node } = boxes[at]!;
    const offset = piece.start + node.position!.start.offset!;
    expect(setMarkdownTaskChecked(file, offset, true)).toBe(
      file.replace(`[ ] ${task}`, `[x] ${task}`),
    );
  }
});

it("drops unsafe link protocols", () => {
  const pieces = markdownPieces(
    `[a](javascript:alert(1)) <a href="javascript:alert(1)">b</a> [c][c]\n\n[c]: javascript:alert(1)`,
    false,
  );
  const links = find(pieces, (node) => node.tagName === "a");
  expect(links).toHaveLength(3);
  for (const { node } of links) expect(node.properties.href ?? "").toBe("");
});

it("cuts inside a wrapper around the whole file, and shows one huge block as text", () => {
  const code = "    x = 1\n".repeat(20_000);
  const pieces = markdownPieces(
    `<div align="center" id="top">\n\n${`${filler}## Part\n\n`.repeat(3)}\`\`\`py\n${code}\`\`\`\n\n</div>\n\nEnd`,
    false,
  );
  expect(pieces.length).toBeGreaterThan(4);
  const wrappers = find(pieces, (node) => node.tagName === "div");
  expect(wrappers.map(({ node }) => node.properties.align)).toEqual(
    pieces.slice(0, -1).map(() => "center"),
  );
  expect(wrappers.filter(({ node }) => node.properties.id !== undefined)).toHaveLength(1);
  expect(pieces.flatMap((piece) => piece.plainText ?? [])).toEqual([code.trimEnd()]);
});
