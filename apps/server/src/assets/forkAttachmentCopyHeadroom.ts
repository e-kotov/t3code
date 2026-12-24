import {
  PROVIDER_SEND_TURN_MAX_FILE_BYTES,
  type ChatAttachment,
} from "@t3tools/contracts/chatAttachment";
import * as Effect from "effect/Effect";
// oxlint-disable effecttsgo/node-builtin-import -- Uses the native filesystem API to publish attachments without replacing existing files.
import * as NodePath from "node:path";
import { reserveLargeUploadSpace } from "./AttachmentUpload.ts";

/** A pending upload has already used disk; admit its one additional copy separately. */
export function withLargeAttachmentCopyHeadroom<E2>(
  destination: string,
  attachment: Pick<ChatAttachment, "name" | "sizeBytes">,
  ErrorType: new (input: { readonly message: string }) => E2,
) {
  return <A, E, R>(copy: Effect.Effect<A, E, R>) =>
    Effect.gen(function* () {
      if (attachment.sizeBytes > PROVIDER_SEND_TURN_MAX_FILE_BYTES) {
        if (
          !(yield* reserveLargeUploadSpace(NodePath.dirname(destination), attachment.sizeBytes, 1))
        ) {
          return yield* Effect.fail(
            new ErrorType({
              message: `Not enough disk space to attach '${attachment.name}' to this thread.`,
            }),
          );
        }
      }
      return yield* copy;
    }).pipe(Effect.scoped);
}
