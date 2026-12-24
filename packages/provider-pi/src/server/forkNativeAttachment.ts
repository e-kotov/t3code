import {
  type ChatAttachment,
  PROVIDER_SEND_TURN_MAX_IMAGE_BYTES,
} from "@t3tools/contracts/chatAttachment";
import { isProviderNativeImageAttachment } from "@t3tools/provider-core/server/attachmentPrompt";
import { imageMimeTypeFromBytes } from "@t3tools/shared/image";
import * as Effect from "effect/Effect";
import type * as FileSystem from "effect/FileSystem";
import * as Stream from "effect/Stream";

export const readPiNativeAttachment = Effect.fnUntraced(function* (
  fs: FileSystem.FileSystem,
  path: string,
  attachment: ChatAttachment,
) {
  if (!isProviderNativeImageAttachment(attachment)) return null;
  const limit = PROVIDER_SEND_TURN_MAX_IMAGE_BYTES;
  const chunks = yield* Stream.runCollect(fs.stream(path, { bytesToRead: limit + 1 }));
  // A file path is already present in the prompt if a native image grows past its limit.
  if (chunks.reduce((size, chunk) => size + chunk.byteLength, 0) > limit) return null;
  const bytes = Buffer.concat(chunks);
  return {
    type: "image" as const,
    data: bytes.toString("base64"),
    mimeType: imageMimeTypeFromBytes(bytes) ?? attachment.mimeType,
  };
});
