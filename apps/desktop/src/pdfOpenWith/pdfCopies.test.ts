// @effect-diagnostics nodeBuiltinImport:off -- Exercises the copy store on a real temporary folder.
import * as NodeFSP from "node:fs/promises";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";

import { copyFileName, PDF_COPY_MAX_AGE_MS, placePdfCopy, sweepPdfCopies } from "./pdfCopies.ts";

const bytes = (text: string) => new TextEncoder().encode(text);
let root = "";
// The file system's clock, since a file's change time cannot be set back.
let NOW = 0;
beforeEach(async () => {
  root = await NodeFSP.mkdtemp(NodePath.join(NodeOS.tmpdir(), "pdf-copies-"));
  NOW = (await NodeFSP.stat(root)).ctimeMs;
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
  const noAttributes = async () => false;
  const later = () => NOW + PDF_COPY_MAX_AGE_MS + 60_000;

  it("keeps every copy for a week of inactivity and leaves other folders alone", async () => {
    const unchanged = await place("/data/unchanged.pdf", "%PDF unchanged");
    const unrelated = NodePath.join(root, "notes");
    await NodeFSP.mkdir(unrelated);

    await sweepPdfCopies({ root, now: NOW, readerAttributes: noAttributes });
    expect(await NodeFSP.readFile(unchanged, "utf8")).toBe("%PDF unchanged");

    await sweepPdfCopies({ root, now: later(), readerAttributes: noAttributes });
    await expect(NodeFSP.stat(unchanged)).rejects.toThrow();
    expect((await NodeFSP.stat(unrelated)).isDirectory()).toBe(true);
  });

  it("never removes a copy the reader changed, in its bytes or its attributes", async () => {
    const edited = await place("/data/edited.pdf", "%PDF edited");
    await NodeFSP.writeFile(edited, "%PDF edited, with highlights");
    const noted = await place("/data/noted.pdf", "%PDF noted");
    const readerAttributes = async (file: string) => file === noted;

    await sweepPdfCopies({ root, now: later(), readerAttributes });
    expect(await NodeFSP.readFile(edited, "utf8")).toBe("%PDF edited, with highlights");
    expect(await NodeFSP.readFile(noted, "utf8")).toBe("%PDF noted");
  });

  it("counts opening the copy as activity", async () => {
    const opened = await place("/data/opened.pdf", "%PDF opened");
    const folder = NodePath.dirname(opened);
    // The folder looks old, but the file changed recently, as when macOS records an open.
    const old = (NOW - PDF_COPY_MAX_AGE_MS * 2) / 1000;
    await NodeFSP.utimes(folder, old, old);
    await NodeFSP.utimes(opened, old, old);
    await sweepPdfCopies({ root, now: NOW + 1000, readerAttributes: noAttributes });
    expect(await NodeFSP.readFile(opened, "utf8")).toBe("%PDF opened");
  });

  it("does nothing when no copy was ever made", async () => {
    await sweepPdfCopies({ root: NodePath.join(root, "missing"), now: NOW });
  });
});
