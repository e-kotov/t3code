import { EnvironmentId, ProjectId, type ScopedThreadRef, ThreadId } from "@t3tools/contracts";
import * as Schema from "effect/Schema";

import { t3Platform } from "../platform/native.ts";

const FILE = "fork-shared-new-chat.json";
const Draft = Schema.Struct({
  environmentId: EnvironmentId,
  threadId: ThreadId,
  projectId: Schema.NullOr(ProjectId),
});
type SharedNewChat = typeof Draft.Type;
const decode = Schema.decodeUnknownOption(Schema.fromJsonString(Draft));

export function readSharedNewChat(): SharedNewChat | null {
  try {
    const draft = decode(t3Platform().readCacheFileSync(FILE));
    return draft._tag === "Some" ? draft.value : null;
  } catch {
    return null;
  }
}

let writes: Promise<void> = Promise.resolve();

function updateSharedNewChat(update: (draft: SharedNewChat | null) => SharedNewChat | null) {
  const write = writes.then(async () => {
    const old = readSharedNewChat();
    const next = update(old);
    if (next === old) return;
    await t3Platform().writeCacheFile(FILE, next === null ? "" : JSON.stringify(next));
  });
  writes = write.catch(() => undefined);
  return write;
}

export function rememberSharedNewChat(ref: ScopedThreadRef, projectId: ProjectId | null) {
  return updateSharedNewChat(() => ({ ...ref, projectId }));
}

export function forgetSharedNewChat(ref: ScopedThreadRef) {
  return updateSharedNewChat((draft) =>
    draft?.environmentId === ref.environmentId && draft.threadId === ref.threadId ? null : draft,
  );
}
