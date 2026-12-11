import { describe, expect, it } from "@effect/vitest";
import { EnvironmentId, MessageId, ThreadId } from "@t3tools/contracts";

import {
  citationJumpForMessage,
  citationJumpForThread,
  createCitationJumpStore,
} from "./forkCitationJump.ts";

const citation = {
  version: 1 as const,
  environmentId: EnvironmentId.make("env"),
  threadId: ThreadId.make("thread"),
  messageId: MessageId.make("reply"),
  text: "quoted",
  start: 0,
  end: 6,
  prefix: "",
  suffix: "",
};

describe("forkCitationJump", () => {
  it("targets only the cited thread and message, and a newer jump replaces an older one", () => {
    const store = createCitationJumpStore();
    let notified = 0;
    store.subscribe(() => {
      notified += 1;
    });
    const first = store.start(citation);
    expect(citationJumpForThread(store.read(), "env", "thread")?.id).toBe(first.id);
    expect(citationJumpForThread(store.read(), "env", "other")).toBeNull();
    expect(citationJumpForMessage(store.read(), "env", "thread", "reply")?.id).toBe(first.id);
    expect(citationJumpForMessage(store.read(), "env", "thread", "another")).toBeNull();

    const second = store.start({ ...citation, messageId: MessageId.make("later") });
    store.finish(first.id);
    expect(store.read()?.id).toBe(second.id);
    store.markSeen(second.id);
    store.markSeen(second.id);
    expect(store.read()?.seen).toBe(true);
    store.finish(second.id);
    expect(store.read()).toBeNull();
    expect(notified).toBe(4);
  });
});
