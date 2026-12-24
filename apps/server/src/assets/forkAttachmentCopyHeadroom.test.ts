// oxlint-disable effecttsgo/node-builtin-import -- Exercises real temporary files and link behavior.
import * as NodeFSP from "node:fs/promises";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { PROVIDER_SEND_TURN_MAX_FILE_BYTES } from "@t3tools/contracts/chatAttachment";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { vi } from "vite-plus/test";
import { withLargeAttachmentCopyHeadroom } from "./forkAttachmentCopyHeadroom.ts";

vi.mock("node:fs/promises", async (importOriginal) => ({
  ...(await importOriginal<typeof NodeFSP>()),
}));

describe("thread copy capacity", () => {
  it.effect("leaves pending data alone when the extra thread copy would not fit", () =>
    Effect.gen(function* () {
      const copy = vi.fn();
      const statfs = vi.spyOn(NodeFSP, "statfs").mockResolvedValue({
        bsize: 1,
        bavail: 1024 * 1024 * 1024,
      } as Awaited<ReturnType<typeof NodeFSP.statfs>>);
      try {
        const result = yield* Effect.sync(copy).pipe(
          withLargeAttachmentCopyHeadroom(
            "/test/attachment.mp4",
            { name: "attachment.mp4", sizeBytes: PROVIDER_SEND_TURN_MAX_FILE_BYTES + 1 },
            class CopyError extends Error {
              constructor({ message }: { message: string }) {
                super(message);
              }
            },
          ),
          Effect.result,
        );
        expect(result._tag).toBe("Failure");
        expect(copy).not.toHaveBeenCalled();
      } finally {
        statfs.mockRestore();
      }
    }).pipe(Effect.provide(NodeServices.layer)),
  );
});
