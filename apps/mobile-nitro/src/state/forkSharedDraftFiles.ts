import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import * as Schema from "effect/Schema";
import * as Atom from "effect/reactivity/Atom";
import { appAtomRegistry } from "./registry.ts";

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

export const suspendedDraftUploadsAtom = Atom.make<ReadonlySet<string>>(new Set<string>()).pipe(
  Atom.keepAlive,
);

/** A staged draft move must not start a destination upload before its association commits. */
export function suspendDraftAttachmentUploads(key: string): () => void {
  appAtomRegistry.set(
    suspendedDraftUploadsAtom,
    new Set([...appAtomRegistry.get(suspendedDraftUploadsAtom), key]),
  );
  return () => {
    const next = new Set(appAtomRegistry.get(suspendedDraftUploadsAtom));
    next.delete(key);
    appAtomRegistry.set(suspendedDraftUploadsAtom, next);
  };
}

type SharedDraftEntries = Readonly<
  Record<
    string,
    {
      readonly environmentId: EnvironmentId;
      readonly attachments: ReadonlyArray<DraftAttachment>;
    }
  >
>;

/** Local-only Android share persistence, independent of the upstream upload registry. */
export function createSharedDraftPersistence(input: {
  readonly read: () => SharedDraftEntries;
  readonly restore: (
    key: string,
    environmentId: EnvironmentId,
    attachments: ReadonlyArray<DraftAttachment>,
  ) => void;
}) {
  type Held = SharedDraftEntries[string] & { readonly key: string };
  const holds = new Map<symbol, Held>();
  let loading: Promise<void> | undefined;
  function merge(current: ReadonlyArray<DraftAttachment>, extra: ReadonlyArray<DraftAttachment>) {
    const ids = new Set(current.map(({ id }) => id));
    return [...current, ...extra.filter(({ id }) => !ids.has(id))];
  }
  function load(): Promise<void> {
    loading ??= readSharedDraftFiles()
      .then((drafts) => {
        for (const { key, environmentId, attachments } of drafts) {
          if (attachments.length > 0) {
            input.restore(
              key,
              environmentId,
              merge(input.read()[key]?.attachments ?? [], attachments),
            );
          }
        }
      })
      .catch((error) => {
        loading = undefined;
        throw error;
      });
    return loading;
  }
  async function flush(): Promise<void> {
    await load();
    const drafts = { ...input.read() };
    for (const { key, environmentId, attachments } of holds.values()) {
      drafts[key] = {
        environmentId,
        attachments: merge(drafts[key]?.attachments ?? [], attachments),
      };
    }
    await writeSharedDraftFiles(drafts);
  }
  function hold(
    key: string,
    environmentId: EnvironmentId,
    attachments: ReadonlyArray<DraftAttachment>,
  ) {
    const shared = attachments.filter(isSharedDraftFile);
    if (!shared.length) return () => {};
    const token = Symbol();
    holds.set(token, { key, environmentId, attachments: shared });
    return () => {
      if (holds.delete(token)) void flush().catch(() => undefined);
    };
  }
  return { load, flush, hold };
}

/** Saved ordinary picks not yet displayed are not deliberate removals. */
export function mergeUnseenDraftAttachments(
  previous: ReadonlyArray<DraftAttachment>,
  attachments: ReadonlyArray<DraftAttachment>,
  saved: ReadonlyArray<DraftAttachment>,
  fromCache: boolean,
): ReadonlyArray<DraftAttachment> {
  if (!fromCache) return attachments;
  const known = new Set([...previous, ...attachments].map(({ id }) => id));
  return [...attachments, ...saved.filter(({ id }) => !known.has(id))];
}
