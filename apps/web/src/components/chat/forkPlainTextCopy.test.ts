import { describe, expect, it } from "vite-plus/test";

import { markdownToClipboardHtml, markdownToPlainText } from "./forkPlainTextCopy";

describe("markdownToPlainText", () => {
  it("strips Markdown syntax while keeping readable prose, lists, and URLs", () => {
    const markdown = [
      "It's live now, in two linked Zenodo records:",
      "",
      "- **Unprocessed source feeds** (from `/source-data/raw/`): https://doi.org/10.5281/zenodo.24841930",
      "- **Processed feeds** (from `/gtfs/`): https://doi.org/10.5281/zenodo.24837569",
      "",
      "Read the [archive guide](https://github.com/e-kotov/transitous-gtfs-netex-archive) or email [Egor](mailto:egor@example.com).",
    ].join("\n");

    expect(markdownToPlainText(markdown)).toBe(
      [
        "It's live now, in two linked Zenodo records:",
        "",
        "- Unprocessed source feeds (from /source-data/raw/): https://doi.org/10.5281/zenodo.24841930",
        "- Processed feeds (from /gtfs/): https://doi.org/10.5281/zenodo.24837569",
        "",
        "Read the archive guide (https://github.com/e-kotov/transitous-gtfs-netex-archive) or email Egor (egor@example.com).",
      ].join("\n"),
    );
  });

  it("handles headings, emphasis, strikethrough, inline code, and code blocks", () => {
    const markdown = [
      "## Summary",
      "",
      "Use *italic*, **bold**, ~~old~~, and `npm test`.",
      "",
      "```sh",
      "echo hello",
      "```",
    ].join("\n");

    expect(markdownToPlainText(markdown)).toBe(
      ["Summary", "", "Use italic, bold, old, and npm test.", "", "echo hello"].join("\n"),
    );
  });

  it("preserves ordered list numbers, task checkboxes, nested lists, and tables", () => {
    const markdown = [
      "3. Third item",
      "   - Nested bullet",
      "4. Fourth item",
      "",
      "- [x] Done",
      "- [ ] Todo",
      "",
      "| Name | Value |",
      "| --- | --- |",
      "| `alpha` | **1** |",
    ].join("\n");

    expect(markdownToPlainText(markdown)).toBe(
      [
        "3. Third item",
        "  - Nested bullet",
        "4. Fourth item",
        "",
        "- [x] Done",
        "- [ ] Todo",
        "",
        "Name | Value",
        "alpha | 1",
      ].join("\n"),
    );
  });

  it("omits internal link protocols while keeping link labels", () => {
    const markdown =
      "See [Thread title](t3-thread://v2/env/123) and [me@example.com](mailto:me@example.com).";
    expect(markdownToPlainText(markdown)).toBe("See Thread title and me@example.com.");
  });

  it("keeps the destination URL when path case, trailing slash, or query differs", () => {
    const markdown = [
      "[https://example.com/Docs](https://example.com/docs)",
      "[https://example.com/docs/](https://example.com/docs)",
      "[https://example.com/a?X=1](https://example.com/a?x=1)",
      "[docs](https://docs/)",
      "[www.example.com/Docs](http://www.example.com/Docs)",
      "[https://Example.com/Docs](https://example.com/Docs)",
    ].join("\n\n");

    expect(markdownToPlainText(markdown)).toBe(
      [
        "https://example.com/Docs (https://example.com/docs)",
        "https://example.com/docs/ (https://example.com/docs)",
        "https://example.com/a?X=1 (https://example.com/a?x=1)",
        "docs (https://docs/)",
        "www.example.com/Docs",
        "https://Example.com/Docs",
      ].join("\n\n"),
    );
  });

  it("returns an empty string for whitespace-only input", () => {
    expect(markdownToPlainText("   \n\t  ")).toBe("");
  });
});

describe("markdownToClipboardHtml", () => {
  it("renders clean semantic HTML with charset prefix and external links", () => {
    const markdown = [
      "Check **bold**, `code`, and [Transitous](https://transitous.org).",
      "",
      "- First item",
      "- Second item",
    ].join("\n");

    const html = markdownToClipboardHtml(markdown);
    expect(html.startsWith('<meta charset="utf-8">')).toBe(true);
    expect(html).toContain("<strong>bold</strong>");
    expect(html).toContain("<code>code</code>");
    expect(html).toContain('<a href="https://transitous.org">Transitous</a>');
    expect(html).toContain("<ul>");
    expect(html).toContain("<li>First item</li>");
    expect(html).not.toContain("data-inline-code");
    expect(html).not.toContain("context-chip-label");
  });

  it("unwraps internal protocol links into plain text in copied HTML", () => {
    const html = markdownToClipboardHtml("Open [My thread](t3-thread://v2/env/id).");
    expect(html).toBe('<meta charset="utf-8"><p>Open My thread.</p>');
  });

  it("returns an empty string for whitespace-only input", () => {
    expect(markdownToClipboardHtml("   ")).toBe("");
  });
});
