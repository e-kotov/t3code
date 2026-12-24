import { describe, expect, it } from "vite-plus/test";
import { selectedProjectPdfs, suggestedPdfSearchName } from "./forkMachinePdfBrowse.logic";

describe("machine PDF picker", () => {
  it("suggests only a complete bounded literal filename, not a path", () => {
    expect(suggestedPdfSearchName("/work/nested/draft #100%.pdf")).toBe("draft #100%.pdf");
    expect(suggestedPdfSearchName("C:\\work\\draft.PDF")).toBe("draft.PDF");
    expect(suggestedPdfSearchName("/work/e\u0301.pdf")).toBe("e\u0301.pdf");
    for (const path of [
      "/work/ leading.pdf",
      "/work/a:b.pdf",
      "/work/a\\b.pdf",
      "/work/a\u0000.pdf",
      `/work/${"a".repeat(253)}.pdf`,
      "/work/draft.txt",
    ]) {
      expect(suggestedPdfSearchName(path)).toBeNull();
    }
  });

  it("returns only safe relative PDF files from the chosen project's results", () => {
    const entries = [
      { path: "outputs/draft #100%.pdf", kind: "file" },
      { path: "docs/report.PDF", kind: "file" },
      { path: "folder.pdf", kind: "directory" },
      { path: "/etc/private.pdf", kind: "file" },
      { path: "dir/../private.pdf", kind: "file" },
      { path: "C:\\private.pdf", kind: "file" },
      { path: "\\\\server\\share\\private.pdf", kind: "file" },
      { path: "~/private.pdf", kind: "file" },
      { path: "notes.txt", kind: "file" },
    ] as const;
    expect(selectedProjectPdfs(entries, false)).toEqual([
      "outputs/draft #100%.pdf",
      "docs/report.PDF",
    ]);
    expect(selectedProjectPdfs(entries, true)).toEqual([]);
  });
});
