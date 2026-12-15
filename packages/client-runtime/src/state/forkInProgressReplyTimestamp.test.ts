import {
  EnvironmentId,
  ThreadId,
  type OrchestrationV2ThreadProjection,
  type ScopedThreadRef,
} from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";
import { Atom, AtomRegistry } from "effect/reactivity";
import { describe, expect, it } from "vite-plus/test";

import {
  createForkLiveReplyUpdatedAtAtoms,
  forkShowsInProgressReplyTimestamp,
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

describe("forkShowsInProgressReplyTimestamp", () => {
  const base = { role: "assistant", isLatestReply: true, runId: "run-1", unsettledRunId: "run-1" };

  it("shows the latest reply of the running response only", () => {
    expect(forkShowsInProgressReplyTimestamp(base)).toBe(true);
    expect(forkShowsInProgressReplyTimestamp({ ...base, isLatestReply: false })).toBe(false);
    expect(forkShowsInProgressReplyTimestamp({ ...base, role: "user" })).toBe(false);
  });

  it("leaves settled responses and earlier runs to the normal footer", () => {
    expect(forkShowsInProgressReplyTimestamp({ ...base, unsettledRunId: null })).toBe(false);
    expect(forkShowsInProgressReplyTimestamp({ ...base, runId: "run-0" })).toBe(false);
    expect(forkShowsInProgressReplyTimestamp({ ...base, runId: null, unsettledRunId: null })).toBe(
      false,
    );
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
