import { describe, expect, it } from "vite-plus/test";
import {
  selectedFilePreview,
  selectedProjectFiles,
  suggestedFileSearchName,
} from "./forkMachinePdfBrowse.logic";

describe("machine file picker", () => {
  it("suggests only a complete bounded literal filename, not a path", () => {
    expect(suggestedFileSearchName("/work/nested/draft #100%.pdf")).toBe("draft #100%.pdf");
    expect(suggestedFileSearchName("C:\\work\\draft.PDF")).toBe("draft.PDF");
    expect(suggestedFileSearchName("/work/e\u0301.pdf")).toBe("e\u0301.pdf");
    expect(suggestedFileSearchName("/work/config.yaml")).toBe("config.yaml");
    expect(suggestedFileSearchName("/work/Makefile")).toBe("Makefile");
    for (const path of [
      "/work/ leading.pdf",
      "/work/a:b.pdf",
      "/work/a\\b.pdf",
      "/work/a\u0000.pdf",
      `/work/${"a".repeat(253)}.pdf`,
      "/work/folder/",
      "/work/..",
    ]) {
      expect(suggestedFileSearchName(path)).toBeNull();
    }
  });

  it("returns only safe relative files from the chosen project's results", () => {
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
      { path: " /etc/private.txt", kind: "file" },
      { path: "wrong.txt ", kind: "file" },
    ] as const;
    expect(selectedProjectFiles(entries, false)).toEqual([
      "outputs/draft #100%.pdf",
      "docs/report.PDF",
      "notes.txt",
    ]);
    expect(selectedProjectFiles(entries, true)).toEqual([]);
  });

  it.each([
    ["draft.pdf", "pdf"],
    ["plot #100%.png", "image"],
    ["sound.mp3", "audio"],
    ["clip.mp4", "video"],
    ["report.docx", "docx"],
    ["table.xlsx", "xlsx"],
    ["table.csv", "text"],
    ["analysis.R", "text"],
    ["report.html", "text"],
    ["README.md", "text"],
    ["diagram.mmd", "text"],
    ["unknown.bin", "text"],
  ] as const)("uses the existing preview path for %s (%s)", (path, kind) => {
    expect(selectedFilePreview(path).kind).toBe(kind);
  });
});
