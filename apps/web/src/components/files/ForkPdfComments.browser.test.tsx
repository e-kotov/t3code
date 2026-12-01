import { EnvironmentId, type ScopedThreadRef, ThreadId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import "~/index.css";
import { useComposerDraftStore } from "~/composerDraftStore";
import { render } from "../../../test/render";
import { capturePdfTextSelection } from "./forkPdfComments";
import { ForkPdfComments } from "./ForkPdfComments";

const THREAD: ScopedThreadRef = {
  environmentId: EnvironmentId.make("pdf-env"),
  threadId: ThreadId.make("pdf-thread"),
};
const TARGET = {
  environmentId: THREAD.environmentId,
  composerDraftTarget: THREAD,
  absolutePath: "/workspace/docs/paper.pdf",
  relativePath: "docs/paper.pdf",
};

// The shape PdfViewer renders: a page per data-pdf-page, pdf.js spans and line breaks inside.
function Pages() {
  return (
    <div role="region" aria-label="Fixture PDF" style={{ height: 400, overflow: "auto" }}>
      <div data-pdf-page="3">
        <canvas aria-label="Page 3" />
        <div data-pdf-text-layer>
          <span role="presentation">Results show</span>
          <br role="presentation" />
          <span role="presentation">a clear effect.</span>
        </div>
      </div>
      <div data-pdf-page="4">
        <div data-pdf-text-layer>
          <span role="presentation">Next page text</span>
        </div>
      </div>
    </div>
  );
}

function select(container: HTMLElement) {
  const [first, , last] = container.querySelectorAll("span[role=presentation]");
  const range = document.createRange();
  range.setStart(first!.firstChild!, "Results ".length);
  range.setEnd(last!.firstChild!, "Next".length);
  const selection = window.getSelection()!;
  selection.removeAllRanges();
  selection.addRange(range);
  return selection;
}

describe("PDF comments", () => {
  it("reads a selection across lines and pages without gluing words", async () => {
    await using screen = await render(<Pages />);
    expect(capturePdfTextSelection(screen.container, select(screen.container))).toEqual({
      text: "show a clear effect. Next",
      startPage: 3,
      endPage: 4,
    });
  });

  it("adds the selected passage with its pages to the composer draft", async () => {
    await using screen = await render(
      <ForkPdfComments target={TARGET}>
        <Pages />
      </ForkPdfComments>,
    );
    select(screen.container);
    await page.getByRole("button", { name: "Add a comment" }).click();
    const draft = page.getByRole("textbox", { name: "Comment on lines Pages 3 to 4" });
    await draft.fill("Is this supported?");
    await userEvent.keyboard("{Control>}{Enter}{/Control}");
    await expect.element(draft).not.toBeInTheDocument();
    const comments = useComposerDraftStore.getState().getComposerDraft(THREAD)?.reviewComments;
    expect(comments).toEqual([
      expect.objectContaining({
        sectionId: "file-pdf:docs/paper.pdf",
        filePath: "docs/paper.pdf",
        rangeLabel: "pages 3 to 4",
        startIndex: 2,
        endIndex: 3,
        text: "Is this supported?",
        diff: "show a clear effect. Next",
      }),
    ]);
  });

  const source = { ...THREAD, threadId: ThreadId.make("pdf-source") };
  const other = { ...THREAD, threadId: ThreadId.make("pdf-other") };
  const target = { ...TARGET, composerDraftTarget: source };

  it.each([
    {
      identity: "file",
      next: {
        ...target,
        absolutePath: "/workspace/docs/other.pdf",
        relativePath: "docs/other.pdf",
      },
    },
    { identity: "composer", next: { ...target, composerDraftTarget: other } },
  ])(
    "keeps a draft on PDF URL renewal but resets it for a different $identity",
    async ({ next }) => {
      const frame = (current: typeof target, url: string) => (
        <ForkPdfComments target={current}>
          <div data-preview-url={url}>
            <Pages />
          </div>
        </ForkPdfComments>
      );
      await using screen = await render(frame(target, "file-a-v1"));
      select(screen.container);
      await page.getByRole("button", { name: "Add a comment" }).click();
      const draft = page.getByRole("textbox", { name: "Comment on lines Pages 3 to 4" });
      await draft.fill("Comment for A only");

      await screen.rerender(frame(target, "file-a-v2"));
      await expect.element(draft).toHaveValue("Comment for A only");
      await screen.rerender(frame(next, "file-b"));
      await expect.element(draft).not.toBeInTheDocument();
      await userEvent.keyboard("{Control>}{Enter}{/Control}");
      expect(
        useComposerDraftStore.getState().getComposerDraft(source)?.reviewComments ?? [],
      ).toEqual([]);
      expect(
        useComposerDraftStore.getState().getComposerDraft(other)?.reviewComments ?? [],
      ).toEqual([]);
    },
  );
});
