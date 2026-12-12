import { describe, expect, it } from "@effect/vitest";
import { EnvironmentId, MessageId, ThreadId } from "@t3tools/contracts";

import {
  citationJumpForMessage,
  citationJumpForThread,
  createCitationJumpStore,
  loadCitationHistory,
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
  it("keeps loading after deferred turns are expanded and stops when the target appears", async () => {
    const pages = ["five deferred", "three deferred", "one deferred", null];
    let calls = 0;
    await loadCitationHistory({
      active: () => true,
      remaining: () => pages[calls] ?? null,
      load: async () => {
        calls++;
        return "loaded";
      },
    });
    expect(calls).toBe(3);
  });

  it("stops when the cursor and deferred turns did not advance", async () => {
    let calls = 0;
    await loadCitationHistory({
      active: () => true,
      remaining: () => "unchanged",
      load: async () => {
        calls++;
        return "loaded";
      },
    });
    expect(calls).toBe(1);
  });

  it("anchors a proposed plan using its timeline row and ignores a replaced jump", () => {
    const store = createCitationJumpStore();
    const before = store.start(citation);
    const plan = store.start({ ...citation, messageId: MessageId.make("plan") });
    store.anchor(before.id, { type: "assistant-message", key: "reply", alignment: 0.2 });
    expect(store.read()?.anchor).toBeUndefined();
    const anchor = { type: "activity-group", key: "plan-row", alignment: 0.2 } as const;
    store.anchor(plan.id, anchor);
    expect(store.read()?.anchor).toEqual(anchor);
  });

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
