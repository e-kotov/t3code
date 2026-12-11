// oxlint-disable effecttsgo/node-builtin-import -- Exercises the copy store on a real temporary folder.
import * as NodeFSP from "node:fs/promises";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";

import { copyFileName, placePdfCopy } from "./pdfCopies.ts";

const bytes = (text: string) => new TextEncoder().encode(text);
let root = "";
beforeEach(async () => {
  root = await NodeFSP.mkdtemp(NodePath.join(NodeOS.tmpdir(), "pdf-copies-"));
});
afterEach(async () => {
  await NodeFSP.rm(root, { recursive: true, force: true });
});

const place = (path: string, content: string) =>
  placePdfCopy({ root, environmentId: "remote", path, bytes: bytes(content) });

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

  it("lets simultaneous opens share one copy, leaving no temporary files", async () => {
    const opened = await Promise.all(
      Array.from({ length: 8 }, () => place("/data/paper.pdf", "%PDF shared")),
    );
    expect(new Set(opened).size).toBe(1);
    expect(await NodeFSP.readFile(opened[0]!, "utf8")).toBe("%PDF shared");
    expect(await NodeFSP.readdir(NodePath.dirname(opened[0]!))).toEqual(["paper.pdf"]);
  });

  it("never replaces a copy the reader changed, even when opens race", async () => {
    const first = await place("/data/paper.pdf", "%PDF one");
    await NodeFSP.writeFile(first, "%PDF one, with my highlights");
    const again = await Promise.all(
      Array.from({ length: 8 }, () => place("/data/paper.pdf", "%PDF one")),
    );
    expect(new Set(again)).toEqual(new Set([first]));
    expect(await NodeFSP.readFile(first, "utf8")).toBe("%PDF one, with my highlights");
  });

  it("keeps two files with one name apart", async () => {
    const a = await place("/data/a/paper.pdf", "%PDF same");
    const b = await place("/data/b/paper.pdf", "%PDF same");
    expect(a).not.toBe(b);
  });
});
