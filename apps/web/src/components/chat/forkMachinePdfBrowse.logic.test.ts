import { describe, expect, it } from "vite-plus/test";
import { selectedProjectPdfs } from "./forkMachinePdfBrowse.logic";

describe("machine PDF picker", () => {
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
