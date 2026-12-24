import { ChatAttachmentId, type ChatAttachment } from "@t3tools/contracts/chatAttachment";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import { readPiNativeAttachment } from "./forkNativeAttachment.ts";

describe("Pi native attachment selection", () => {
  it.effect("leaves an SVG file as a path instead of reading it as a native image", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const file: ChatAttachment = {
        type: "file",
        id: ChatAttachmentId.make("file-1"),
        name: "diagram.svg",
        mimeType: "image/svg+xml",
        sizeBytes: 128,
      };
      expect(yield* readPiNativeAttachment(fs, "/test/diagram.svg", file)).toBeNull();
    }).pipe(
      Effect.provide(
        FileSystem.layerNoop({
          stream: () => {
            throw new Error("file must not be read");
          },
        }),
      ),
    ),
  );
});
