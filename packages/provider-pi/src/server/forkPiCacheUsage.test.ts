import { assert, it } from "@effect/vitest";
import { ProviderSessionId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import * as AdapterHarness from "@t3tools/provider-testing/adapterHarness";
import * as Effect from "effect/Effect";

import { makeFakePi, makeFakePiAdapter, pi } from "./fakePi.testkit.ts";
import { withPiCacheUsage } from "./forkPiCacheUsage.ts";

it.effect("keeps the last real Pi cache report with background compaction off", () =>
  Effect.gen(function* () {
    const fake = yield* makeFakePi();
    const harness = yield* AdapterHarness.open(yield* makeFakePiAdapter(fake), {
      threadId: ThreadId.make("pi-cache-usage"),
      providerSessionId: ProviderSessionId.make("pi-cache-usage"),
      model: "default",
      runtimePolicy: { runtimeMode: "full-access", interactionMode: "default", cwd: process.cwd() },
      backgroundCompaction: Effect.succeed(false),
    });
    const thread = yield* harness.ensureThread();
    yield* thread.startTurn("Hello pi");
    yield* fake.takeRequest("prompt");
    fake.queueStats({ contextUsage: { tokens: 42_052, contextWindow: 272_000 } });

    const assistantEnd = (
      input: number,
      cacheRead: number,
      cacheWrite: number,
      output: number,
    ) => ({
      type: "message_end",
      message: {
        role: "assistant",
        usage: {
          input,
          cacheRead,
          cacheWrite,
          cacheWrite1h: 0,
          output,
          totalTokens: input + cacheRead + cacheWrite + output,
        },
      },
    });
    yield* fake.emitAll(
      pi.promptAck(),
      pi.agentStart,
      pi.assistantStart,
      assistantEnd(10, 1_024, 40_801, 130),
      pi.assistantStart,
      assistantEnd(8, 41_825, 173, 46),
      pi.assistantStart,
      assistantEnd(0, 0, 0, 0),
      pi.agentEnd(),
      pi.settled(),
    );
    const completed = yield* harness.awaitEventOf(
      "provider_turn.updated",
      (event) => event.providerTurn.status === "completed",
    );
    assert.deepInclude(completed.providerTurn.tokenUsage, {
      usedTokens: 42_052,
      inputTokens: 42_006,
      cachedInputTokens: 41_825,
      cacheCreationTokens: 173,
      promptCacheTtlMs: 5 * 60_000,
      outputTokens: 46,
    });
    assert.deepInclude(completed.providerTurn.turnTokenUsage, {
      usageScope: "main_agent",
      usageStatus: "complete",
      inputTokens: 83_841,
      cachedInputTokens: 42_849,
      cacheCreationTokens: 40_974,
      outputTokens: 176,
    });
  }).pipe(Effect.scoped, Effect.provide(AdapterHarness.testLayer())),
);

it("reads the cache lifetime from writes that split out one-hour tokens and keeps it across reads", () => {
  const modelSelection = {
    instanceId: ProviderInstanceId.make("pi"),
    model: "anthropic/claude-opus-5-6",
  };
  const report = (usage: Record<string, number>, promptCacheTtlMs?: number) =>
    withPiCacheUsage({}, usage, {
      turnInput: { modelSelection },
      lastMessageUsage: promptCacheTtlMs === undefined ? undefined : { promptCacheTtlMs },
    });
  const cacheScopeKey = "pi:anthropic/claude-opus-5-6";
  const hour = 60 * 60_000;

  assert.deepEqual(report({ cacheWrite: 900, cacheWrite1h: 900 }), {
    cacheScopeKey,
    cacheCreationTokens: 900,
    promptCacheTtlMs: hour,
  });
  assert.strictEqual(
    report({ cacheWrite: 900, cacheWrite1h: 400 }, hour).promptCacheTtlMs,
    5 * 60_000,
  );
  assert.strictEqual(report({ cacheWrite: 0, cacheWrite1h: 0 }, hour).promptCacheTtlMs, hour);
  // Without the one-hour split, a write says nothing about its lifetime.
  assert.deepEqual(report({ cacheWrite: 5_488 }), { cacheScopeKey, cacheCreationTokens: 5_488 });
});
