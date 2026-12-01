// @effect-diagnostics nodeBuiltinImport:off -- Exercises the copy store on a real temporary folder.
import * as NodeFSP from "node:fs/promises";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";

import { copyFileName, PDF_COPY_MAX_AGE_MS, placePdfCopy, sweepPdfCopies } from "./pdfCopies.ts";

const bytes = (text: string) => new TextEncoder().encode(text);
// 2026-12-01T12:00:00Z
const NOW = 1_796_126_400_000;

let root = "";
beforeEach(async () => {
  root = await NodeFSP.mkdtemp(NodePath.join(NodeOS.tmpdir(), "pdf-copies-"));
});
afterEach(async () => {
  await NodeFSP.rm(root, { recursive: true, force: true });
});

const place = (path: string, content: string) =>
  placePdfCopy({ root, environmentId: "remote", path, bytes: bytes(content), now: NOW });

describe("copyFileName", () => {
  it("keeps the PDF's own name and makes any other name a safe PDF name", () => {
    expect(copyFileName("/data/Smith 2024: Mobility.pdf")).toBe("Smith 2024: Mobility.pdf");
    expect(copyFileName("C:\\papers\\report.PDF")).toBe("report.PDF");
    expect(copyFileName("/data/notes\u0007")).toBe("notes.pdf");
    expect(copyFileName("/data/..")).toBe("document.pdf");
    expect(copyFileName("")).toBe("document.pdf");
  });
});

describe("placePdfCopy", () => {
  it("reuses the copy for unchanged bytes, even after the reader changed it", async () => {
    const first = await place("/data/paper.pdf", "%PDF one");
    expect(NodePath.basename(first)).toBe("paper.pdf");
    expect(NodePath.dirname(NodePath.dirname(first))).toBe(root);
    await NodeFSP.writeFile(first, "%PDF one, with my highlights");

    const again = await place("/data/paper.pdf", "%PDF one");
    expect(again).toBe(first);
    expect(await NodeFSP.readFile(again, "utf8")).toBe("%PDF one, with my highlights");
  });

  it("puts a new revision beside the old copy instead of over it", async () => {
    const first = await place("/data/paper.pdf", "%PDF one");
    const second = await place("/data/paper.pdf", "%PDF two");
    expect(second).not.toBe(first);
    expect(await NodeFSP.readFile(first, "utf8")).toBe("%PDF one");
    expect(await NodeFSP.readFile(second, "utf8")).toBe("%PDF two");
    expect((await NodeFSP.readdir(NodePath.dirname(second))).toSorted()).toEqual(["paper.pdf"]);
  });

  it("keeps two files with one name apart", async () => {
    const a = await place("/data/a/paper.pdf", "%PDF same");
    const b = await place("/data/b/paper.pdf", "%PDF same");
    expect(a).not.toBe(b);
  });
});

describe("sweepPdfCopies", () => {
  it("removes unchanged copies, keeps changed ones for a week and leaves other files", async () => {
    const unchanged = await place("/data/unchanged.pdf", "%PDF unchanged");
    const changed = await place("/data/changed.pdf", "%PDF changed");
    await NodeFSP.writeFile(changed, "%PDF changed, annotated");
    const unrelated = NodePath.join(root, "notes");
    await NodeFSP.mkdir(unrelated);

    await sweepPdfCopies({ root, now: NOW });
    await expect(NodeFSP.stat(unchanged)).rejects.toThrow();
    expect(await NodeFSP.readFile(changed, "utf8")).toBe("%PDF changed, annotated");
    expect((await NodeFSP.stat(unrelated)).isDirectory()).toBe(true);

    await sweepPdfCopies({ root, now: NOW + PDF_COPY_MAX_AGE_MS + 1 });
    await expect(NodeFSP.stat(changed)).rejects.toThrow();
    expect((await NodeFSP.stat(unrelated)).isDirectory()).toBe(true);
  });

  it("does nothing when no copy was ever made", async () => {
    await sweepPdfCopies({ root: NodePath.join(root, "missing"), now: NOW });
  });
});
