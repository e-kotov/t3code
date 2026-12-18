import { describe, expect, it, vi } from "vite-plus/test";

import { render } from "../../../test/render";
import "../../index.css";

import { ensureClientSettingsHydrated } from "../../hooks/useSettings";
import { chatMarkdownClipboardPayload } from "@t3tools/shared/markdownClipboard";
import ChatMarkdown from "../ChatMarkdown";
import { ForkAssistantCopyButtons } from "./ForkCopyButtonPair";

function spyOnClipboard() {
  const written: Array<Record<string, string>> = [];
  const write = vi.spyOn(navigator.clipboard, "write").mockImplementation(async (items) => {
    const record: Record<string, string> = {};
    for (const item of items) {
      for (const type of item.types) {
        const blob = await item.getType(type);
        record[type] = await blob.text();
      }
    }
    written.push(record);
  });
  const writeText = vi.spyOn(navigator.clipboard, "writeText").mockImplementation(async (text) => {
    written.push({ "text/plain": text });
  });
  return {
    written,
    [Symbol.dispose]() {
      write.mockRestore();
      writeText.mockRestore();
    },
  };
}

describe("ForkAssistantCopyButtons", () => {
  it("copies dual-format Markdown + HTML and stripped plain text", async () => {
    await ensureClientSettingsHydrated();
    const markdown = "Check **bold** and [Transitous](https://transitous.org) with `/gtfs/`.";

    await using screen = await render(<ForkAssistantCopyButtons text={markdown} />, {
      router: false,
    });
    using clipboard = spyOnClipboard();

    const copyButton = screen.getByRole("button", { name: "Copy message", exact: true });
    const plainButton = screen.getByRole("button", { name: "Copy as plain text", exact: true });

    // Both buttons are icon-only; labels live in aria-label and tooltip.
    expect(copyButton.element().textContent?.trim()).toBe("");
    expect(plainButton.element().textContent?.trim()).toBe("");

    await copyButton.click();
    await vi.waitFor(() => expect(clipboard.written).toHaveLength(1));
    expect(clipboard.written[0]?.["text/plain"]).toBe(markdown);
    expect(clipboard.written[0]?.["text/html"]).toContain("<strong>bold</strong>");
    expect(clipboard.written[0]?.["text/html"]).toContain(
      '<a href="https://transitous.org">Transitous</a>',
    );
    expect(clipboard.written[0]?.["text/html"]).toContain("<code>/gtfs/</code>");

    await plainButton.click();
    await vi.waitFor(() => expect(clipboard.written).toHaveLength(2));
    expect(clipboard.written[1]?.["text/plain"]).toBe(
      "Check bold and Transitous (https://transitous.org) with /gtfs/.",
    );
    expect(clipboard.written[1]?.["text/html"]).toBeUndefined();
  });
});

describe("ForkMarkdownBlockquote copy controls", () => {
  it("copies a blockquote without outer markers as Markdown + HTML or plain text", async () => {
    await ensureClientSettingsHydrated();
    const text = [
      "Draft reply:",
      "",
      "> It's live now:",
      ">",
      "> - **Raw feeds** from `/source-data/raw/`: https://doi.org/10.5281/zenodo.24841930",
      "> - See [the repo](https://github.com/e-kotov/transitous-gtfs-netex-archive).",
    ].join("\n");

    await using screen = await render(<ChatMarkdown cwd="/tmp/project" text={text} />);
    using clipboard = spyOnClipboard();

    const copyQuote = screen.getByRole("button", { name: "Copy quote", exact: true });
    const copyPlain = screen.getByRole("button", { name: "Copy quote as plain text", exact: true });

    await copyQuote.click();
    await vi.waitFor(() => expect(clipboard.written).toHaveLength(1));

    const richPlain = clipboard.written[0]?.["text/plain"] ?? "";
    const richHtml = clipboard.written[0]?.["text/html"] ?? "";
    expect(richPlain).not.toMatch(/^>/m);
    expect(richPlain).toContain("**Raw feeds**");
    expect(richPlain).toContain("`/source-data/raw/`");
    expect(richPlain).toContain(
      "[the repo](https://github.com/e-kotov/transitous-gtfs-netex-archive)",
    );
    expect(richHtml).not.toContain("<blockquote");
    expect(richHtml).toContain("<strong>Raw feeds</strong>");
    expect(richHtml).toContain(
      '<a href="https://github.com/e-kotov/transitous-gtfs-netex-archive">the repo</a>',
    );

    await copyPlain.click();
    await vi.waitFor(() => expect(clipboard.written).toHaveLength(2));

    expect(clipboard.written[1]?.["text/plain"]).toBe(
      [
        "It's live now:",
        "",
        "- Raw feeds from /source-data/raw/: https://doi.org/10.5281/zenodo.24841930",
        "- See the repo (https://github.com/e-kotov/transitous-gtfs-netex-archive).",
      ].join("\n"),
    );
    expect(clipboard.written[1]?.["text/html"]).toBeUndefined();
  });

  it("renders only one copy pair on nested blockquotes and preserves the inner quote", async () => {
    await ensureClientSettingsHydrated();
    const text = "> Outer line\n>\n> > Inner quote";

    await using screen = await render(<ChatMarkdown cwd="/tmp/project" text={text} />);
    using clipboard = spyOnClipboard();

    const quoteButtons = screen.getByRole("button", { name: "Copy quote", exact: true }).elements();
    expect(quoteButtons).toHaveLength(1);

    await screen.getByRole("button", { name: "Copy quote", exact: true }).click();
    await vi.waitFor(() => expect(clipboard.written).toHaveLength(1));
    expect(clipboard.written[0]?.["text/plain"]).toBe("Outer line\n\n> Inner quote");
    expect(clipboard.written[0]?.["text/html"]).toContain("<blockquote>");
  });

  it("keeps fences for rich copy and exact bytes for plain copy on code-only quotes", async () => {
    await ensureClientSettingsHydrated();
    const text = ["> ```python", "> # setup", "> x = 1", "> ```"].join("\n");

    await using screen = await render(<ChatMarkdown cwd="/tmp/project" text={text} />);
    using clipboard = spyOnClipboard();

    await screen.getByRole("button", { name: "Copy quote", exact: true }).click();
    await vi.waitFor(() => expect(clipboard.written).toHaveLength(1));
    expect(clipboard.written[0]?.["text/plain"]).toBe("```python\n# setup\nx = 1\n```");
    expect(clipboard.written[0]?.["text/html"]).toContain("<pre><code># setup\nx = 1");
    expect(clipboard.written[0]?.["text/html"]).not.toContain("<h1");

    await screen.getByRole("button", { name: "Copy quote as plain text", exact: true }).click();
    await vi.waitFor(() => expect(clipboard.written).toHaveLength(2));
    expect(clipboard.written[1]?.["text/plain"]).toBe("# setup\nx = 1");
    expect(clipboard.written[1]?.["text/html"]).toBeUndefined();
  });

  it("keeps code fences when a quote mixes prose and code blocks", async () => {
    await ensureClientSettingsHydrated();
    const text = ["> Run this:", ">", "> ```python", "> # setup", "> x = 1", "> ```"].join("\n");

    await using screen = await render(<ChatMarkdown cwd="/tmp/project" text={text} />);
    using clipboard = spyOnClipboard();

    await screen.getByRole("button", { name: "Copy quote", exact: true }).click();
    await vi.waitFor(() => expect(clipboard.written).toHaveLength(1));
    const expected = "Run this:\n\n```python\n# setup\nx = 1\n```";
    expect(clipboard.written[0]?.["text/plain"]).toBe(expected);
    expect(clipboard.written[0]?.["text/html"]).toContain("<pre><code># setup\nx = 1");
    expect(clipboard.written[0]?.["text/html"]).not.toContain("<h1");

    await screen.getByRole("button", { name: "Copy quote as plain text", exact: true }).click();
    await vi.waitFor(() => expect(clipboard.written).toHaveLength(2));
    expect(clipboard.written[1]?.["text/plain"]).toBe("Run this:\n\n# setup\nx = 1");
    expect(clipboard.written[1]?.["text/html"]).toBeUndefined();
  });

  it("does not attach blockquote copy buttons to GitHub alert callouts", async () => {
    await ensureClientSettingsHydrated();
    await using screen = await render(
      <ChatMarkdown cwd="/tmp/project" text={"> [!NOTE]\n> Heads up"} />,
    );

    expect(screen.getByRole("button", { name: "Copy quote", exact: true }).query()).toBeNull();
  });

  it("keeps copy button chrome out of manual text-selection copies", async () => {
    await ensureClientSettingsHydrated();
    await using screen = await render(
      <ChatMarkdown cwd="/tmp/project" text={"Before\n\n> Quoted **text**\n\nAfter"} />,
    );

    const range = document.createRange();
    range.selectNodeContents(screen.container);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);

    const payload = chatMarkdownClipboardPayload(selection);
    selection.removeAllRanges();
    expect(payload?.text).toBe("Before\n\n> Quoted **text**\n\nAfter");
    expect(payload?.html).not.toContain("<button");
  });
});
