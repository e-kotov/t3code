import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { OrchestrationV2ThreadProjection } from "@t3tools/contracts/orchestrationV2";
import * as DateTime from "effect/DateTime";
import * as Atom from "effect/reactivity/Atom";
import * as AtomRegistry from "effect/reactivity/AtomRegistry";
import { describe, expect, it } from "vite-plus/test";

import type { ThreadFeedEntry } from "../work-log/threadFeed.ts";
import {
  createForkInProgressReplyAtoms,
  createForkLiveReplyUpdatedAtAtoms,
  forkInProgressReplyId,
  forkInProgressReplyItemId,
  forkMayShowInProgressReplyTime,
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

interface ReplyShape {
  readonly text?: string;
  readonly delivery?: "async";
  readonly attachments?: ReadonlyArray<unknown>;
  readonly textOmitted?: true;
}

const replyItem = (id: string, runId: string | null, shape: ReplyShape = {}) => ({
  id,
  type: "assistant_message",
  runId,
  text: shape.text ?? `${id} text`,
  ...(shape.delivery ? { delivery: shape.delivery } : {}),
  ...(shape.attachments ? { attachments: shape.attachments } : {}),
  ...(shape.textOmitted ? { textOmitted: true } : {}),
});

const reply = (id: string, runId: string | null, shape: ReplyShape = {}) => {
  const projected = replyItem(id, runId, shape);
  return {
    type: "message",
    message: {
      id,
      role: "assistant",
      runId,
      text: projected.text,
      attachments: shape.attachments ?? [],
      projectedItem: { item: projected },
    },
  } as unknown as ThreadFeedEntry;
};

const userMessage = (id: string, runId: string) =>
  ({
    type: "message",
    message: { id, role: "user", runId, text: "ask", attachments: [] },
  }) as unknown as ThreadFeedEntry;

const liveItems = (...replies: ReadonlyArray<ReturnType<typeof replyItem>>) =>
  replies.map((projected) => ({ item: projected })) as unknown as VisibleTurnItems;

describe("forkInProgressReplyId", () => {
  it("picks the latest reply of the running response", () => {
    const feed = [userMessage("ask", "run-1"), reply("first", "run-1"), reply("second", "run-1")];
    expect(forkInProgressReplyId(feed, "run-1")).toBe("second");
  });

  it("keeps the time on the normal reply when an async reply follows it", () => {
    const feed = [reply("answer", "run-1"), reply("background", "run-1", { delivery: "async" })];
    expect(forkInProgressReplyId(feed, "run-1")).toBe("answer");
    expect(forkInProgressReplyId([...feed, reply("next", "run-1")], "run-1")).toBe("next");
  });

  it("leaves the time on the previous reply until a new reply shows something", () => {
    const shown = reply("shown", "run-1");
    expect(forkInProgressReplyId([shown, reply("new", "run-1", { text: " " })], "run-1")).toBe(
      "shown",
    );
    expect(forkInProgressReplyId([shown, reply("new", "run-1", { text: "Hi" })], "run-1")).toBe(
      "new",
    );
    const file = reply("file", "run-1", { text: "", attachments: [{ id: "a" }] });
    expect(forkInProgressReplyId([shown, file], "run-1")).toBe("file");
  });

  it("leaves settled responses and earlier runs to the normal footer", () => {
    const feed = [reply("old", "run-0"), userMessage("ask", "run-1")];
    expect(forkInProgressReplyId(feed, null)).toBeNull();
    expect(forkInProgressReplyId(feed, "run-1")).toBeNull();
    expect(forkInProgressReplyId([reply("empty", "run-1", { text: "" })], "run-1")).toBeNull();
  });
});

describe("forkInProgressReplyItemId", () => {
  it("applies the same rule to live turn items, counting omitted text as shown", () => {
    const shown = replyItem("shown", "run-1");
    expect(
      forkInProgressReplyItemId(liveItems(shown, replyItem("new", "run-1", { text: "" })), "run-1"),
    ).toBe("shown");
    expect(
      forkInProgressReplyItemId(
        liveItems(shown, replyItem("deduped", "run-1", { text: "", textOmitted: true })),
        "run-1",
      ),
    ).toBe("deduped");
    expect(
      forkInProgressReplyItemId(
        liveItems(shown, replyItem("background", "run-1", { delivery: "async" })),
        "run-1",
      ),
    ).toBe("shown");
    expect(forkInProgressReplyItemId(liveItems(shown), null)).toBeNull();
  });

  it("moves the live pick once, when the new reply's first text arrives", () => {
    const items = Atom.make<VisibleTurnItems>(liveItems(replyItem("shown", "run-1")));
    const pick = createForkInProgressReplyAtoms(() => items)(ref, "run-1");
    const registry = AtomRegistry.make();
    const seen: Array<string | null> = [];
    const unsubscribe = registry.subscribe(pick, (value) => seen.push(value), { immediate: true });

    const shown = replyItem("shown", "run-1");
    registry.set(items, liveItems(shown, replyItem("new", "run-1", { text: "" })));
    registry.set(items, liveItems(shown, replyItem("new", "run-1", { text: "Hi" })));
    registry.set(items, liveItems(shown, replyItem("new", "run-1", { text: "Hi there" })));
    unsubscribe();

    expect(seen).toEqual(["shown", "new"]);
  });
});

describe("forkMayShowInProgressReplyTime", () => {
  it("lets replies of the running response carry the time", () => {
    const answer = { role: "assistant", runId: "run-1" };
    expect(forkMayShowInProgressReplyTime(answer, "run-1")).toBe(true);
    expect(forkMayShowInProgressReplyTime({ role: "user", runId: "run-1" }, "run-1")).toBe(false);
    expect(forkMayShowInProgressReplyTime(answer, "run-0")).toBe(false);
    expect(forkMayShowInProgressReplyTime({ role: "assistant", runId: null }, null)).toBe(false);
    expect(forkMayShowInProgressReplyTime(null, "run-1")).toBe(false);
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
