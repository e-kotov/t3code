import { EnvironmentId } from "@t3tools/contracts";
import * as Schema from "effect/Schema";

import { t3Platform } from "../platform/native.ts";
import type { DraftAttachment } from "./composerAttachments.ts";

const FILE = "fork-shared-draft-files.json";
const sharedId = /^share_[a-f0-9]{64}_[0-9]+$/;
const cachePath = /^composer-attachments\/[^/\\]+$/;

const document = Schema.Record(
  Schema.String,
  Schema.Struct({
    environmentId: EnvironmentId,
    attachments: Schema.Array(
      Schema.Struct({
        id: Schema.String,
        kind: Schema.Literals(["image", "file", "video"]),
        path: Schema.String,
        name: Schema.String,
        mimeType: Schema.String,
        sizeBytes: Schema.Number,
        width: Schema.Number,
        height: Schema.Number,
        thumbnailPath: Schema.String,
      }),
    ),
  }),
);

const decode = Schema.decodeUnknownOption(Schema.fromJsonString(document));

export function isSharedDraftFile(attachment: DraftAttachment): boolean {
  return sharedId.test(attachment.id);
}

export async function readSharedDraftFiles() {
  const serialized = await t3Platform().readCacheFile(FILE);
  const decoded = decode(serialized);
  if (decoded._tag === "None") return [];
  return Promise.all(
    Object.entries(decoded.value).map(async ([key, draft]) => {
      const files = await Promise.all(
        draft.attachments.map(async (attachment) =>
          isSharedDraftFile(attachment) &&
          cachePath.test(attachment.path) &&
          (attachment.thumbnailPath === "" || cachePath.test(attachment.thumbnailPath)) &&
          (await t3Platform()
            .cacheFilesSize(attachment.path)
            .catch(() => 0)) > 0
            ? attachment
            : null,
        ),
      );
      return {
        key,
        environmentId: draft.environmentId,
        attachments: files.filter((file) => file !== null),
      };
    }),
  );
}

let writes: Promise<void> = Promise.resolve();

export function writeSharedDraftFiles(
  drafts: Readonly<
    Record<
      string,
      {
        readonly environmentId: EnvironmentId;
        readonly attachments: ReadonlyArray<DraftAttachment>;
      }
    >
  >,
): Promise<void> {
  const shared = Object.fromEntries(
    Object.entries(drafts).flatMap(([key, draft]) => {
      const attachments = draft.attachments.filter(isSharedDraftFile);
      return attachments.length > 0
        ? [[key, { environmentId: draft.environmentId, attachments }]]
        : [];
    }),
  );
  const serialized = JSON.stringify(shared);
  const write = writes.then(() => t3Platform().writeCacheFile(FILE, serialized));
  writes = write.catch(() => undefined);
  return write;
}
