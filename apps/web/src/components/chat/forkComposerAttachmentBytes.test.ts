import { describe, expect, it } from "vite-plus/test";
import { composerFilesHaveSameBytes } from "./forkComposerAttachmentBytes";

describe("bounded attachment comparison", () => {
  it("finds a difference beyond the first slice without reading either full file", async () => {
    const prefix = new Uint8Array(1024 * 1024);
    const file = (tail: string) => {
      const fixture = new File([prefix, tail], "attachment.dat");
      fixture.arrayBuffer = async () => {
        throw new Error("whole-file read");
      };
      return fixture;
    };
    expect(await composerFilesHaveSameBytes(file("a"), file("a"))).toBe(true);
    expect(await composerFilesHaveSameBytes(file("a"), file("b"))).toBe(false);
  });
});
