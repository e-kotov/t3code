import * as Atom from "effect/reactivity/Atom";

import {
  decodeForkConversationOptions,
  DEFAULT_FORK_CONVERSATION_OPTIONS,
  encodeForkConversationOptions,
  type ForkConversationOptions,
} from "../features/home/forkConversationList.ts";
import { t3Platform } from "../platform/native.ts";
import { appAtomRegistry } from "./registry.ts";

// A file of its own beside preferences.json, so upstream's preference schema stays untouched.
const OPTIONS_FILE = "fork-conversation-list.json";

function readSavedOptions(): ForkConversationOptions {
  try {
    return decodeForkConversationOptions(t3Platform().readCacheFileSync(OPTIONS_FILE));
  } catch {
    return DEFAULT_FORK_CONVERSATION_OPTIONS;
  }
}

export const forkConversationOptionsAtom = Atom.make<ForkConversationOptions>(
  readSavedOptions(),
).pipe(Atom.keepAlive, Atom.withLabel("nitro:fork-conversation-list"));

let writes: Promise<void> = Promise.resolve();

export function saveForkConversationOptions(patch: Partial<ForkConversationOptions>): void {
  const next = { ...appAtomRegistry.get(forkConversationOptionsAtom), ...patch };
  appAtomRegistry.set(forkConversationOptionsAtom, next);
  writes = writes
    .catch(() => undefined)
    .then(() => t3Platform().writeCacheFile(OPTIONS_FILE, encodeForkConversationOptions(next)));
}
