import { ComposerContextRecord } from "@t3tools/contracts/composerContext";
import { projectComposerContextForProvider } from "@t3tools/shared/composerContextReferences";
import * as Schema from "effect/Schema";
import { expect, it } from "vite-plus/test";

import {
  reviewCommentContextLabel,
  reviewCommentContextRecord,
  reviewCommentContextReference,
} from "~/lib/composerContextRecords";
import { formatInlineContextReference } from "@t3tools/client-runtime/composer-editor/inline-context-references";
import { buildPdfReviewComment } from "./forkPdfComments";

const decodeRecord = Schema.decodeUnknownSync(ComposerContextRecord);

it("sends the agent the PDF path, its pages and the quoted text", () => {
  const comment = buildPdfReviewComment({
    id: "pdf-comment-1",
    filePath: "docs/paper.pdf",
    selection: { text: "show a clear effect. Next", startPage: 3, endPage: 4 },
    text: "  Is this claim supported?  ",
  });
  expect(reviewCommentContextLabel(comment)).toBe("paper.pdf pages 3 to 4");

  // Drafts persist records as JSON and decode them with the wire schema.
  const record = decodeRecord(JSON.parse(JSON.stringify(reviewCommentContextRecord(comment))));
  const sent = projectComposerContextForProvider({
    text: `About ${formatInlineContextReference(reviewCommentContextReference(comment))}`,
    records: [record],
  });
  expect(sent).toContain("file: docs/paper.pdf");
  expect(sent).toContain("range: pages 3 to 4 (2-3)");
  expect(sent).toContain("comment:\n  Is this claim supported?");
  expect(sent).toContain("text:\n  show a clear effect. Next");
});

it("names a single page", () => {
  const comment = buildPdfReviewComment({
    id: "pdf-comment-2",
    filePath: "paper.pdf",
    selection: { text: "a quote", startPage: 7, endPage: 7 },
    text: "Note",
  });
  expect(reviewCommentContextLabel(comment)).toBe("paper.pdf page 7");
});
