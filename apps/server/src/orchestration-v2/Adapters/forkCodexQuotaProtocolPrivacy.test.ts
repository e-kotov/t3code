import { assert, describe, it } from "@effect/vitest";
import { ProviderSessionId, ThreadId } from "@t3tools/contracts/baseSchemas";
import * as ProviderEventLoggers from "@t3tools/provider-core/server/ProviderEventLoggers";
import * as Effect from "effect/Effect";
import type { CodexAppServerProtocolLogEvent } from "effect-codex-app-server/protocol";
import { makeCodexAppServerProtocolLogger } from "./CodexAdapter.ts";
import { makeForkCodexQuotaProtocolPrivacy } from "./forkCodexQuotaProtocolPrivacy.ts";

const frame = (
  direction: CodexAppServerProtocolLogEvent["direction"],
  payload: unknown,
): CodexAppServerProtocolLogEvent => ({ direction, stage: "decoded", payload });
const out = (payload: unknown) => frame("outgoing", payload);
const incoming = (payload: unknown) => frame("incoming", payload);
const privateRequest = (id: unknown) => out({ id, method: "account/rateLimits/read" });
const privateReply = (id: unknown) =>
  incoming({ id, result: { accountId: "fixture-account", ordinaryUsageAllowed: true } });

describe("private Codex quota protocol log filtering", () => {
  it("suppresses both account reads and correlated result/error responses without hiding ordinary frames", () => {
    const filter = makeForkCodexQuotaProtocolPrivacy();
    assert.equal(
      filter(out({ id: 1, method: "account/read", params: { refreshToken: false } })),
      false,
    );
    assert.equal(filter(privateRequest(2)), false);
    assert.equal(
      filter(incoming({ id: "1", result: { account: { email: "fixture@example.test" } } })),
      false,
    );
    assert.equal(filter(incoming({ id: 2, error: { message: "fixture private data" } })), false);
    assert.equal(filter(incoming({ id: 2, result: { accountId: "late-private" } })), false);
    assert.equal(filter(out({ id: 3, method: "thread/start" })), true);
    assert.equal(filter(incoming({ id: "3", result: { thread: { id: "ordinary" } } })), true);
    assert.equal(filter(incoming({ method: "turn/completed", params: {} })), true);
    assert.equal(
      filter(incoming({ method: "account/rateLimits/updated", params: { fixture: "private" } })),
      false,
    );
    assert.equal(
      filter({ direction: "incoming", stage: "raw", payload: "fixture private" }),
      false,
    );
    assert.equal(
      filter({
        direction: "incoming",
        stage: "decode_failed",
        payload: { operation: "decode-wire-message", issueCount: 1 },
      }),
      true,
    );
  });
  it("fails closed for malformed IDs, late replies after timeouts, and private ID eviction", () => {
    const filter = makeForkCodexQuotaProtocolPrivacy();
    for (let id = 1; id <= 140; id++) assert.equal(filter(privateRequest(id)), false);
    for (const id of [1, "1", 140, null, {}, "unknown", undefined])
      assert.equal(filter(privateReply(id)), false);
    assert.equal(filter(out({ id: 1, method: "thread/read" })), true);
    assert.equal(filter(privateReply(1)), false);
    assert.equal(filter(out({ id: 141, method: "thread/read" })), true);
    assert.equal(filter(privateReply(141)), false);
    assert.equal(filter(incoming({ id: 141, error: { message: "ordinary error" } })), true);
    const malformed = makeForkCodexQuotaProtocolPrivacy();
    assert.equal(malformed(privateRequest(null)), false);
    assert.equal(malformed(privateReply(null)), false);
    assert.equal(malformed(out({ id: 3, method: "thread/read" })), true);
    assert.equal(malformed(privateReply(3)), false);
    assert.equal(malformed(incoming({ method: "turn/completed" })), true);
    assert.equal(
      malformed(incoming({ method: "turn/completed", result: { accountId: "private" } })),
      false,
    );
  });
  it("correlates account server requests separately from normal client requests", () => {
    const filter = makeForkCodexQuotaProtocolPrivacy();
    assert.equal(filter(incoming({ id: "same", method: "account/refresh" })), false);
    assert.equal(filter(out({ id: "same", result: { accountId: "private" } })), false);
    assert.equal(filter(out({ id: "same", method: "thread/read" })), true);
    assert.equal(filter(incoming({ id: "same", result: { thread: { id: "ordinary" } } })), true);
  });
});

it.effect(
  "the actual persistent Codex native protocol logger writes no private observation data",
  () =>
    Effect.gen(function* () {
      const writes: Array<{ readonly event: unknown; readonly threadId: ThreadId | null }> = [];
      const logger: ProviderEventLoggers.EventNdjsonLogger = {
        filePath: "/tmp/synthetic-events.log",
        write: (event, threadId) =>
          Effect.sync(() => {
            writes.push({ event, threadId });
          }),
        close: () => Effect.void,
      };
      const log = makeCodexAppServerProtocolLogger({
        nativeEventLogger: logger,
        providerSessionId: ProviderSessionId.make("fixture-protocol-session"),
      })!;
      yield* log(out({ id: 1, method: "account/read", params: { refreshToken: false } }));
      yield* log(
        incoming({ id: "1", result: { account: { email: "fixture-private-email@example.test" } } }),
      );
      yield* log(privateRequest(2));
      yield* log(privateReply(2));
      yield* log(incoming({ id: "2", error: { message: "fixture-private-error" } }));
      yield* log(incoming({ id: null, result: { accountId: "fixture-private-malformed" } }));
      yield* log(
        incoming({
          method: "account/rateLimits/updated",
          params: { accountId: "fixture-private-push" },
        }),
      );
      yield* log(
        out({
          id: 3,
          method: "thread/start",
          params: { config: { "shell_environment_policy.set.T3CODE_THREAD_ID": "fixture-thread" } },
        }),
      );
      yield* log(incoming({ id: 3, result: { thread: { id: "fixture-native" } } }));
      yield* log(incoming({ method: "turn/completed", params: { threadId: "fixture-native" } }));
      yield* log({
        direction: "incoming",
        stage: "decode_failed",
        payload: { operation: "decode-wire-message", issueCount: 1 },
      });
      assert.equal(writes.length, 4);
      assert.deepEqual(
        writes.map((write) => write.threadId),
        ["fixture-thread", "fixture-thread", "fixture-thread", null],
      );
      const persisted = JSON.stringify(writes);
      for (const marker of [
        "fixture-private",
        "fixture-account",
        "ordinaryUsageAllowed",
        "account/rateLimits/read",
        "account/read",
      ])
        assert.equal(persisted.includes(marker), false);
      assert.equal(persisted.includes("thread/start"), true);
      assert.equal(persisted.includes("decode_failed"), true);
    }),
);
