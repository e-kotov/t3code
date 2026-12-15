import {
  EnvironmentId,
  ThreadId,
  type OrchestrationV2ThreadProjection,
  type ScopedThreadRef,
} from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";
import { Atom, AtomRegistry } from "effect/reactivity";
import { describe, expect, it } from "vite-plus/test";

import type { ThreadFeedEntry } from "../work-log/threadFeed.ts";
import {
  createForkLiveReplyUpdatedAtAtoms,
  forkInProgressReplyId,
} from "./forkInProgressReplyTimestamp.ts";

type VisibleTurnItems = OrchestrationV2ThreadProjection["visibleTurnItems"];

const ref: ScopedThreadRef = {
  environmentId: EnvironmentId.make("environment"),
  threadId: ThreadId.make("thread"),
};

const item = (id: string, type: string, updatedAt: string) =>
  ({
    item: { id, type, updatedAt: DateTime.makeUnsafe(updatedAt) },
  }) as unknown as VisibleTurnItems[number];

const reply = (id: string, runId: string | null, delivery?: "async") =>
  ({
    type: "message",
    message: {
      id,
      role: "assistant",
      runId,
      projectedItem: { item: { type: "assistant_message", ...(delivery ? { delivery } : {}) } },
    },
  }) as unknown as ThreadFeedEntry;

const userMessage = (id: string, runId: string) =>
  ({ type: "message", message: { id, role: "user", runId } }) as unknown as ThreadFeedEntry;

describe("forkInProgressReplyId", () => {
  it("picks the latest reply of the running response", () => {
    const feed = [userMessage("ask", "run-1"), reply("first", "run-1"), reply("second", "run-1")];
    expect(forkInProgressReplyId(feed, "run-1")).toBe("second");
  });

  it("keeps the time on the normal reply when an async reply follows it", () => {
    const feed = [reply("answer", "run-1"), reply("background", "run-1", "async")];
    expect(forkInProgressReplyId(feed, "run-1")).toBe("answer");
    expect(forkInProgressReplyId([...feed, reply("next", "run-1")], "run-1")).toBe("next");
  });

  it("leaves settled responses and earlier runs to the normal footer", () => {
    const feed = [reply("old", "run-0"), userMessage("ask", "run-1")];
    expect(forkInProgressReplyId(feed, null)).toBeNull();
    expect(forkInProgressReplyId(feed, "run-1")).toBeNull();
  });
});

describe("createForkLiveReplyUpdatedAtAtoms", () => {
  it("follows the live reply to the minute and notifies only when the minute changes", () => {
    const items = Atom.make<VisibleTurnItems>([]);
    const liveUpdatedAt = createForkLiveReplyUpdatedAtAtoms(() => items);
    const registry = AtomRegistry.make();
    const atom = liveUpdatedAt(ref, "reply");
    const seen: Array<string | null> = [];
    const unsubscribe = registry.subscribe(atom, (value) => seen.push(value), {
      immediate: true,
    });

    registry.set(items, [item("reply", "assistant_message", "2026-12-15T07:45:41.911Z")]);
    registry.set(items, [item("reply", "assistant_message", "2026-12-15T07:45:58.002Z")]);
    registry.set(items, [item("reply", "assistant_message", "2026-12-15T07:46:03.500Z")]);
    unsubscribe();

    expect(seen).toEqual([null, "2026-12-15T07:45:00.000Z", "2026-12-15T07:46:00.000Z"]);
  });

  it("ignores items that are not assistant replies", () => {
    const items = Atom.make<VisibleTurnItems>([
      item("reply", "command_execution", "2026-12-15T07:45:41.911Z"),
    ]);
    const registry = AtomRegistry.make();
    expect(registry.get(createForkLiveReplyUpdatedAtAtoms(() => items)(ref, "reply"))).toBeNull();
  });
});
