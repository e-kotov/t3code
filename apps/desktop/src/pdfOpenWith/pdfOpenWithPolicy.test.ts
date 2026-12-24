import { PDF_OPEN_WITH_MAX_BYTES } from "@t3tools/contracts/fork/forkPdfOpenWith";
import { describe, expect, it } from "vite-plus/test";

import { decidePdfOpenWith } from "./pdfOpenWithPolicy.ts";

const context = { hostEnvironmentId: "host", appPaths: ["/Applications/Skim.app"] };
const local = { _tag: "local" as const, environmentId: "host", appPath: "/Applications/Skim.app" };
const copy = {
  _tag: "copy" as const,
  environmentId: "remote",
  path: "/data/paper.pdf",
  appPath: null,
};

describe("decidePdfOpenWith", () => {
  it("opens a PDF on this Mac in a listed app or the default app", () => {
    expect(decidePdfOpenWith({ ...local, path: "/Users/me/a b.PDF" }, context)._tag).toBe(
      "Allowed",
    );
    expect(
      decidePdfOpenWith({ ...local, path: "/Users/me/a.pdf", appPath: null }, context)._tag,
    ).toBe("Allowed");
  });

  it("refuses apps macOS did not list, other environments and other files", () => {
    for (const input of [
      { ...local, path: "/Users/me/a.pdf", appPath: "/Applications/Terminal.app" },
      { ...local, path: "/Users/me/a.pdf", environmentId: "remote" },
      { ...local, path: "relative/a.pdf" },
      { ...local, path: "/Users/me/script.sh" },
    ]) {
      expect(decidePdfOpenWith(input, context)._tag).toBe("Refused");
    }
    expect(
      decidePdfOpenWith(
        { ...local, path: "/Users/me/a.pdf" },
        { ...context, hostEnvironmentId: null },
      )._tag,
    ).toBe("Refused");
  });

  it("copies a remote PDF only when it has bytes and fits one message", () => {
    expect(decidePdfOpenWith({ ...copy, bytes: new Uint8Array([37]) }, context)._tag).toBe(
      "Allowed",
    );
    expect(decidePdfOpenWith({ ...copy, bytes: new Uint8Array() }, context)._tag).toBe("Refused");
    const tooLarge = { byteLength: PDF_OPEN_WITH_MAX_BYTES + 1 } as Uint8Array;
    expect(decidePdfOpenWith({ ...copy, bytes: tooLarge }, context)._tag).toBe("Refused");
  });
});
