import { EnvironmentId } from "@t3tools/contracts";
import { describe, expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import "~/index.css";
import type { DraftId } from "~/composerDraftStore";
import { render } from "../../../test/render";

const { addReviewComment } = vi.hoisted(() => ({ addReviewComment: vi.fn() }));

vi.mock(import("~/composerDraftStore"), async (original) => {
  const actual = await original();
  const store = (selector: (state: { addReviewComment: typeof addReviewComment }) => unknown) =>
    selector({ addReviewComment });
  return {
    ...actual,
    useComposerDraftStore: Object.assign(store, actual.useComposerDraftStore),
  } as typeof actual;
});

import { capturePdfTextSelection } from "./forkPdfComments";
import { ForkPdfComments } from "./ForkPdfComments";

const DRAFT = "draft-pdf" as DraftId;
const TARGET = {
  environmentId: EnvironmentId.make("pdf-env"),
  composerDraftTarget: DRAFT,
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

  it("adds the selected passage with its pages to the composer", async () => {
    addReviewComment.mockClear();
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
    expect(addReviewComment).toHaveBeenCalledExactlyOnceWith(
      DRAFT,
      expect.objectContaining({
        sectionId: "file-pdf:docs/paper.pdf",
        filePath: "docs/paper.pdf",
        rangeLabel: "pages 3 to 4",
        startIndex: 2,
        endIndex: 3,
        text: "Is this supported?",
        diff: "show a clear effect. Next",
      }),
    );
    await expect.element(draft).not.toBeInTheDocument();
  });
});
