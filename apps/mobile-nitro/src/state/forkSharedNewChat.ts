import { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import * as Schema from "effect/Schema";

import { t3Platform } from "../platform/native.ts";

const FILE = "fork-shared-new-chat.json";
const Draft = Schema.Struct({
  environmentId: EnvironmentId,
  threadId: ThreadId,
  projectId: Schema.NullOr(ProjectId),
});
type SharedNewChat = typeof Draft.Type;
const decode = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Array(Draft)));
const decodeLegacy = Schema.decodeUnknownOption(Schema.fromJsonString(Draft));

export function readSharedNewChats(): ReadonlyArray<SharedNewChat> {
  try {
    const raw = t3Platform().readCacheFileSync(FILE);
    const drafts = decode(raw);
    if (drafts._tag === "Some") return drafts.value;
    const legacy = decodeLegacy(raw);
    return legacy._tag === "Some" ? [legacy.value] : [];
  } catch {
    return [];
  }
}

export function readSharedNewChat(ref?: ScopedThreadRef): SharedNewChat | null {
  const drafts = readSharedNewChats();
  if (ref === undefined) return drafts[0] ?? null;
  return (
    drafts.find(
      ({ threadId, environmentId }) =>
        threadId === ref.threadId && environmentId === ref.environmentId,
    ) ?? null
  );
}

export async function chooseNewChatDraft(
  choose: (drafts: ReadonlyArray<SharedNewChat>) => Promise<number>,
): Promise<
  | { readonly kind: "new" }
  | { readonly kind: "resume"; readonly draft: SharedNewChat }
  | { readonly kind: "cancel" }
> {
  const drafts = readSharedNewChats();
  if (drafts.length === 0) return { kind: "new" };
  const index = await choose(drafts);
  if (index === drafts.length) return { kind: "new" };
  const draft = drafts[index];
  return draft === undefined ? { kind: "cancel" } : { kind: "resume", draft };
}

let writes: Promise<void> = Promise.resolve();

function updateSharedNewChats(
  update: (drafts: ReadonlyArray<SharedNewChat>) => ReadonlyArray<SharedNewChat>,
) {
  const write = writes.then(async () => {
    const old = readSharedNewChats();
    const next = update(old);
    if (next.length === old.length && next.every((draft, index) => draft === old[index])) return;
    await t3Platform().writeCacheFile(FILE, JSON.stringify(next));
  });
  writes = write.catch(() => undefined);
  return write;
}

export function rememberSharedNewChat(ref: ScopedThreadRef, projectId: ProjectId | null) {
  return updateSharedNewChats((drafts) => [
    { ...ref, projectId },
    ...drafts.filter((draft) => draft.threadId !== ref.threadId),
  ]);
}

export function forgetSharedNewChat(ref: ScopedThreadRef) {
  return updateSharedNewChats((drafts) =>
    drafts.filter(
      (draft) => draft.environmentId !== ref.environmentId || draft.threadId !== ref.threadId,
    ),
  );
}
