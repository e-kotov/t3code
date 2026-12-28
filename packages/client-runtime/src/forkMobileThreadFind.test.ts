import { describe, expect, it, vi } from "vite-plus/test";
import { MessageId } from "@t3tools/contracts/baseSchemas";
import type { OrchestrationV2SearchThreadResult } from "@t3tools/contracts/orchestrationV2";
import {
  createForkThreadFindOpenStore,
  createForkThreadFindSession,
} from "./forkMobileThreadFind.ts";
import {
  requestThreadMessageJump,
  pendingThreadMessageJump,
  pendingThreadMessageJumpRequest,
  finishThreadMessageJump,
} from "./threadMessageJump.ts";
const hit = (
  entryId: string,
  activeIndex = 0,
  occurrence = 0,
): OrchestrationV2SearchThreadResult => ({
  snapshotSequence: 4,
  totalMatches: 3,
  activeIndex,
  match: { entryId, runId: null, occurrence },
});
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
function harness() {
  const requests: {
    query: Parameters<Parameters<typeof createForkThreadFindSession>[0]["search"]>[0];
    signal: AbortSignal;
    reply: ReturnType<typeof deferred<OrchestrationV2SearchThreadResult | null>>;
  }[] = [];
  const cancel = vi.fn();
  const jump = vi.fn((_entryId: string) => cancel);
  const session = createForkThreadFindSession({
    debounceMs: 0,
    search: (query, signal) => {
      const reply = deferred<OrchestrationV2SearchThreadResult | null>();
      requests.push({ query, signal, reply });
      return reply.promise;
    },
    jump,
  });
  return { requests, cancel, jump, session };
}
describe("mobile thread find", () => {
  it("debounces only the latest query and cancels the delay when closed", async () => {
    vi.useFakeTimers();
    try {
      const search = vi.fn(async () => null);
      const session = createForkThreadFindSession({ debounceMs: 250, search, jump: vi.fn() });
      session.setQuery("old");
      await vi.advanceTimersByTimeAsync(100);
      session.setQuery("new");
      await vi.advanceTimersByTimeAsync(249);
      expect(search).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(search).toHaveBeenCalledExactlyOnceWith({ query: "new" }, expect.any(AbortSignal));
      session.setQuery("later");
      session.clear();
      await vi.advanceTimersByTimeAsync(250);
      expect(search).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
  it("only lands the latest request and cancels work when closed", async () => {
    const h = harness();
    h.session.setQuery(" old ");
    h.session.setQuery(" new ");
    expect(h.requests[0]?.query).toEqual({ query: "old" });
    expect(h.requests[0]?.signal.aborted).toBe(true);
    h.requests[1]!.reply.resolve(hit("new"));
    await h.requests[1]!.reply.promise;
    h.requests[0]!.reply.resolve(hit("old"));
    await h.requests[0]!.reply.promise;
    expect(h.session.read().result?.match?.entryId).toBe("new");
    expect(h.jump.mock.calls).toEqual([["new"]]);
    h.session.setQuery("later");
    h.session.clear();
    expect(h.requests[2]?.signal.aborted).toBe(true);
    h.requests[2]!.reply.resolve(hit("stale"));
    await h.requests[2]!.reply.promise;
    expect(h.jump.mock.calls).toEqual([["new"]]);
    expect(h.session.read().draft).toBe("");
  });
  it("moves through multiple occurrences even on the same row", async () => {
    const h = harness();
    h.session.setQuery("term");
    h.requests[0]!.reply.resolve(hit("same", 0, 0));
    await h.requests[0]!.reply.promise;
    h.session.step(1);
    expect(h.requests[1]?.query).toEqual({
      query: "term",
      start: { entryId: "same", occurrence: 0 },
      offset: 1,
    });
    expect(h.cancel).toHaveBeenCalledTimes(1);
    h.requests[1]!.reply.resolve(hit("same", 1, 1));
    await h.requests[1]!.reply.promise;
    h.session.step(-1);
    expect(h.requests[2]?.query).toEqual({
      query: "term",
      start: { entryId: "same", occurrence: 1 },
      offset: -1,
    });
    h.requests[2]!.reply.resolve(hit("same", 0, 0));
    await h.requests[2]!.reply.promise;
    expect(h.jump.mock.calls).toEqual([["same"], ["same"], ["same"]]);
    h.session.clear();
  });
  it("allows retry after failure without a jump", async () => {
    const h = harness();
    h.session.setQuery("one");
    h.requests[0]!.reply.resolve(null);
    await h.requests[0]!.reply.promise;
    expect(h.session.read().error).toBe(true);
    expect(h.jump).not.toHaveBeenCalled();
    h.session.setQuery("one");
    expect(h.requests).toHaveLength(2);
    h.session.clear();
  });
  it("does not jump after subscriber clears the result", async () => {
    const h = harness();
    const unsub = h.session.subscribe(() => {
      if (h.session.read().result) h.session.clear();
    });
    h.session.setQuery("one");
    h.requests[0]!.reply.resolve(hit("one"));
    await h.requests[0]!.reply.promise;
    expect(h.jump).not.toHaveBeenCalled();
    unsub();
  });
  it("scopes open state and does not clear a newer same-row citation", () => {
    const store = createForkThreadFindOpenStore();
    store.open("env-a:thread");
    store.open("env-b:thread");
    store.close("env-a:thread");
    expect(store.isOpen("env-a:thread")).toBe(false);
    expect(store.isOpen("env-b:thread")).toBe(true);
    const key = "test:find-same-row",
      id = MessageId.make("message");
    const cancelFind = requestThreadMessageJump(key, id);
    const oldRequest = pendingThreadMessageJumpRequest(key);
    const cancelCitation = requestThreadMessageJump(key, id);
    cancelFind();
    finishThreadMessageJump(key, oldRequest);
    expect(pendingThreadMessageJump(key)).toBe(id);
    cancelCitation();
    expect(pendingThreadMessageJump(key)).toBe(null);
  });
});
