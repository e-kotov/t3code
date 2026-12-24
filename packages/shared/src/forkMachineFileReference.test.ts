import { describe, expect, it } from "vite-plus/test";
import {
  formatMachineFileReference,
  parseMachineFileReference,
} from "./forkMachineFileReference.ts";

describe("machine file references", () => {
  it.each([
    { environmentId: "machine-linux", path: "/home/user/Report #100%.pdf", line: 42, column: 7 },
    {
      environmentId: "machine-windows",
      path: "C:\\Work Space\\report #100%.txt",
      line: 20,
      endLine: 24,
    },
    { environmentId: "machine/%", path: "/work/notes:42" },
    { environmentId: "machine-b", path: "/work/docs #100%.pdf", line: 10, column: 2, endLine: 20 },
    { environmentId: "unknown", path: "/work/folder/" },
  ])("round trips a quoted location", (reference) => {
    const written = formatMachineFileReference(reference);
    expect(written).not.toBeNull();
    expect(parseMachineFileReference(written!)).toEqual(reference);
  });

  it("keeps explicit line anchors apart from encoded literal hashes", () => {
    expect(parseMachineFileReference("t3-file://v1/machine/%2Fwork%2Fnotes%23L10#L3C5")).toEqual({
      environmentId: "machine",
      path: "/work/notes#L10",
      line: 3,
      column: 5,
    });
  });

  it.each([
    "t3-file://v2/machine/%2Fwork%2Fnotes.txt",
    "t3-file://v1//%2Fwork%2Fnotes.txt",
    "t3-file://v1/machine/relative.txt",
    "t3-file://v1/machine/%2F%2Fhost%2Fshare%2Fa.txt",
    "t3-file://v1/machine/%5C%5Chost%5Cshare%5Ca.txt",
    "t3-file://v1/machine/%2Fwork%2Fbroken%FF",
    "t3-file://v1/machine/%2Fwork%2Fnotes.txt?query=1",
    "t3-file://v1/machine/%2Fwork%2Fnotes.txt#L3C5-L7C9",
    "t3-file://v1/machine/%2Fwork%2Fnotes.txt#L3-L7C9",
    "t3-file://v1/machine/%2Fwork%2Fnotes.txt:0",
    "t3-file://v1/machine/%2Fwork%2Fnotes.txt:9007199254740992",
    "t3-file://v1/machine/%2Fwork%2F%00notes.txt",
  ])("rejects malformed or unsafe references", (written) => {
    expect(parseMachineFileReference(written)).toBeNull();
  });
});
