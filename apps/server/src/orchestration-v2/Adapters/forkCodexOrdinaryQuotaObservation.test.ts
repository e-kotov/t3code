import { assert, describe, it } from "@effect/vitest";
import { ProviderSessionId, RunAttemptId, RunId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { CodexSettings } from "@t3tools/contracts/settings";
import * as AdapterHarness from "@t3tools/provider-testing/adapterHarness";
import * as IdAllocator from "@t3tools/provider-core/server/IdAllocator";
import * as ProviderAdapter from "@t3tools/provider-core/server/ProviderAdapter";
import * as Digest from "effect/crypto/Digest";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import * as TestClock from "effect/testing/TestClock";
import { makeReplayServerConfig } from "../../../testkit/ProviderReplayHarness.ts";
import * as ServerSettings from "../../serverSettings.ts";
import * as CodexSampleUsage from "../../usage/CodexSampleUsage.ts";
import { ServerConfig } from "../../config.ts";
import { makeCodexAdapter } from "./CodexAdapter.ts";
import { makeFakeCodexClient } from "./CodexFakeClient.ts";
import type { V2GetAccountResponse } from "effect-codex-app-server/schema";
import { CODEX_DEFAULT_INSTANCE_ID } from "./CodexAdapterSupport.ts";
import {
  makeForkCodexOrdinaryQuotaObserver,
  makeForkCodexQuotaProbeTracker,
  type ForkCodexOrdinaryQuotaProbe,
  type ForkCodexOrdinaryQuotaRead,
} from "./forkCodexOrdinaryQuotaObservation.ts";

const now = Date.parse("2026-12-27T12:00:00Z");
const resetMs = now + 60 * 60 * 1000;
const resetAt = "2026-12-27T13:00:00.000Z";
const sessionId = ProviderSessionId.make("fixture-session");
const threadId = ThreadId.make("fixture-thread");
const runId = RunId.make("fixture-run");
const attemptId = RunAttemptId.make("fixture-attempt");
const modelSelection = { instanceId: CODEX_DEFAULT_INSTANCE_ID, model: "gpt-5.4" };
const turn = { threadId, runId, attemptId, providerTurnOrdinal: 1, modelSelection };
const nativeId = "fixture-native";
const failure = { code: "usageLimitExceeded", resetAt };
const login = { account: "fixture\0account-A", workspaceId: "account-A" };
const liveAccount: V2GetAccountResponse = {
  requiresOpenaiAuth: true,
  account: { type: "chatgpt", email: "fixture", planType: "pro" },
};
const blocked: ForkCodexOrdinaryQuotaRead = {
  accountId: "account-A",
  ordinaryUsageAllowed: false,
  rateLimits: {
    limitId: "codex",
    rateLimitReachedType: "rate_limit_reached",
    spendControlReached: false,
    credits: { hasCredits: false, unlimited: false },
    primary: { usedPercent: 100, resetsAt: resetMs / 1000, windowDurationMins: 300 },
    secondary: {
      usedPercent: 10,
      resetsAt: (resetMs + 86400000) / 1000,
      windowDurationMins: 10080,
    },
  },
};
const recovered: ForkCodexOrdinaryQuotaRead = {
  ...blocked,
  ordinaryUsageAllowed: true,
  rateLimits: {
    ...blocked.rateLimits,
    rateLimitReachedType: null,
    primary: { ...blocked.rateLimits.primary!, usedPercent: 0 },
  },
};
const fresh = (read: ForkCodexOrdinaryQuotaRead = recovered): ForkCodexOrdinaryQuotaProbe => ({
  read,
  accountKey: login.account,
  startedAtMs: now + 1000,
  completedAtMs: now + 2000,
});
function fixture(native = true, sentModel = modelSelection.model) {
  let current = login;
  const observer = makeForkCodexOrdinaryQuotaObserver({
    providerInstanceId: CODEX_DEFAULT_INSTANCE_ID,
    providerSessionId: sessionId,
    login,
    currentLogin: () => current,
  });
  observer.noteNativeLoad(nativeId, {
    modelProvider: "openai",
    model: modelSelection.model,
    thread: { id: nativeId },
  });
  observer.noteStart(turn, native, nativeId, sentModel);
  return { observer, changeGeneration: () => (current = { ...login }) };
}
type Observer = ReturnType<typeof makeForkCodexOrdinaryQuotaObserver>;
const observe = (
  observer: Observer,
  read: ForkCodexOrdinaryQuotaRead = blocked,
  before: V2GetAccountResponse = liveAccount,
  after: V2GetAccountResponse = liveAccount,
) => {
  const claim = observer.claimRead(turn, failure.code);
  if (!claim) return;
  const verified = observer.verifyRead(turn, claim, before, after, read, now);
  if (verified) observer.observeBlocked(turn, failure, verified);
};

describe("private Codex ordinary quota detector", () => {
  it("binds the exact failing attempt and emits only a fresh private hint", () => {
    const { observer } = fixture();
    observe(observer);
    assert.deepEqual(observer.get(threadId, runId), {
      ...turn,
      providerInstanceId: CODEX_DEFAULT_INSTANCE_ID,
      providerSessionId: sessionId,
      resetAt,
      observedAtMs: now,
    });
    assert.equal(observer.matchesRecovery(threadId, runId, fresh(), now + 2001), true);
    assert.equal(observer.runtimeHooks().forkOrdinaryQuotaRecoveryHint(), undefined);
    assert.equal(observer.claimRead(turn, failure.code), undefined);
  });
  it("rejects current helper identity if the live account differs within the same workspace", () => {
    const other = {
      ...liveAccount,
      account: { type: "chatgpt" as const, email: "other", planType: "pro" },
    };
    for (const [before, after] of [
      [other, liveAccount],
      [liveAccount, other],
    ] as const) {
      const { observer } = fixture();
      observe(observer, blocked, before, after);
      assert.equal(observer.get(threadId, runId), undefined);
    }
  });
  it("rejects API-key/gateway/mismatched model and generic 429", () => {
    const { observer } = fixture();
    assert.equal(observer.claimRead(turn, "rateLimitExceeded"), undefined);
    observe(observer, blocked, { ...liveAccount, account: { type: "apiKey" } });
    assert.equal(observer.get(threadId, runId), undefined);
    for (const { observer } of [fixture(false), fixture(true, "other-model")]) {
      observe(observer);
      assert.equal(observer.get(threadId, runId), undefined);
    }
  });
  it("rejects stale exact-run reads when a new attempt supersedes them", () => {
    const { observer } = fixture();
    const claim = observer.claimRead(turn, failure.code)!;
    const replacement = { ...turn, attemptId: RunAttemptId.make("fixture-attempt-2") };
    observer.noteStart(replacement, true, nativeId, modelSelection.model);
    assert.equal(
      observer.verifyRead(turn, claim, liveAccount, liveAccount, blocked, now),
      undefined,
    );
    assert.equal(observer.claimRead(replacement, failure.code), undefined);
    assert.equal(observer.get(threadId, runId), undefined);
  });
  it("invalidates evidence on session closure, login generation, model reroute and native unload", () => {
    for (const kind of ["session", "generation", "reroute", "closed"] as const) {
      const { observer, changeGeneration } = fixture();
      observe(observer);
      assert.notEqual(observer.get(threadId, runId), undefined);
      if (kind === "session") observer.invalidate();
      if (kind === "generation") changeGeneration();
      if (kind === "reroute") observer.noteNativeSettings(nativeId, "openai", "other-model");
      if (kind === "closed") observer.noteNativeClosed(nativeId);
      assert.equal(observer.get(threadId, runId), undefined);
    }
  });
  it("rejects sparse quota mutation while an observation read is in flight", () => {
    const { observer } = fixture();
    const claim = observer.claimRead(turn, failure.code)!;
    observer.noteQuotaMutation(now + 1);
    assert.equal(
      observer.verifyRead(turn, claim, liveAccount, liveAccount, blocked, now),
      undefined,
    );
  });
  it("rejects ambiguous, paid, nonmatching and unknown ordinary blocker evidence", () => {
    const rejected: readonly ForkCodexOrdinaryQuotaRead[] = [
      { ...blocked, accountId: null },
      { ...blocked, accountId: "account-B" },
      { ...blocked, ordinaryUsageAllowed: null },
      { ...blocked, ordinaryUsageAllowed: true },
      { ...blocked, rateLimits: { ...blocked.rateLimits, limitId: "premium" } },
      { ...blocked, rateLimits: { ...blocked.rateLimits, rateLimitReachedType: null } },
      { ...blocked, rateLimits: { ...blocked.rateLimits, spendControlReached: null } },
      { ...blocked, rateLimits: { ...blocked.rateLimits, credits: null } },
      {
        ...blocked,
        rateLimits: { ...blocked.rateLimits, credits: { hasCredits: true, unlimited: false } },
      },
      { ...blocked, rateLimits: { ...blocked.rateLimits, secondary: null } },
      {
        ...blocked,
        rateLimits: {
          ...blocked.rateLimits,
          primary: { ...blocked.rateLimits.primary!, resetsAt: resetMs / 1000 + 1 },
        },
      },
      {
        ...blocked,
        rateLimitsByLimitId: { codex: blocked.rateLimits, premium: blocked.rateLimits },
      },
    ];
    for (const read of rejected) {
      const { observer } = fixture();
      observe(observer, read);
      assert.equal(observer.get(threadId, runId), undefined);
    }
  });
  it("never turns percentages or stale/mismatched display snapshots into recovery hints", () => {
    const { observer } = fixture();
    observe(observer);
    const time = now + 2001;
    for (const probe of [
      fresh({ ...recovered, ordinaryUsageAllowed: null }),
      fresh({ ...recovered, accountId: "account-B" }),
      { ...fresh(), accountKey: "other\0account-A" },
      { ...fresh(), startedAtMs: now - 1 },
      { ...fresh(), completedAtMs: time + 1 },
      fresh({ ...recovered, rateLimits: { ...recovered.rateLimits, secondary: null } }),
    ])
      assert.equal(observer.matchesRecovery(threadId, runId, probe, time), false);
    assert.equal(observer.matchesRecovery(threadId, runId, fresh(), now + 32001), false);
    assert.equal(observer.matchesRecovery(threadId, runId, fresh(), resetMs), false);
    observer.noteQuotaMutation(now + 1001);
    assert.equal(observer.matchesRecovery(threadId, runId, fresh(), time), false);
  });
  it("private status identity invalidates across credential generations", () => {
    const tracker = makeForkCodexQuotaProbeTracker();
    const auth = {
      status: "authenticated" as const,
      type: "chatgpt" as const,
      email: "fixture",
      workspaceId: "account-A",
    };
    tracker.updateAuth(auth);
    const generation = tracker.identity();
    tracker.updateAuth(auth);
    assert.equal(tracker.identity(), generation);
    tracker.invalidate();
    assert.equal(tracker.identity(), undefined);
    tracker.updateAuth(auth);
    assert.notEqual(tracker.identity(), generation);
  });
});

const layer = Layer.merge(AdapterHarness.testLayer(), ServerSettings.layerTest());
const settings = Schema.decodeSync(CodexSettings)({});
it.effect.each([
  "known",
  "unknown",
  "stalled-account",
  "other-user",
  "generation-changed",
] as const)("original terminal precedes private proof (%s)", (mode) =>
  Effect.gen(function* () {
    yield* TestClock.setTime(now);
    let currentIdentity = login;
    let rateReads = 0;
    const accountStarted = yield* Deferred.make<void>();
    const observationStarted = yield* Deferred.make<void>();
    const fake = yield* makeFakeCodexClient({
      onTurnStart: ({ threadId: nativeThread, turnId, controller }) =>
        Effect.gen(function* () {
          if (mode === "known")
            yield* controller.emitNotification("account/rateLimits/updated", {
              rateLimits: blocked.rateLimits,
            });
          yield* controller.completeTurn({
            threadId: nativeThread,
            turnId,
            status: "failed",
            error: { message: "Usage limit reached.", codexErrorInfo: "usageLimitExceeded" },
          });
        }),
      onRequest: (method, _, _controller, fallback) => {
        if (method === "account/read") {
          if (mode === "stalled-account")
            return Deferred.succeed(accountStarted, undefined).pipe(Effect.andThen(Effect.never));
          return Effect.succeed(
            mode === "other-user"
              ? { ...liveAccount, account: { type: "chatgpt", email: "other", planType: "pro" } }
              : liveAccount,
          );
        }
        if (method !== "account/rateLimits/read") return fallback();
        return Effect.gen(function* () {
          ++rateReads;
          if (mode !== "known" && rateReads === 1) return blocked;
          if (mode === "generation-changed") currentIdentity = { ...login };
          yield* Deferred.succeed(observationStarted, undefined);
          return blocked;
        });
      },
    });
    const serverConfig = yield* makeReplayServerConfig("fork-codex-ordinary-quota").pipe(
      Effect.orDie,
    );
    const adapter = yield* makeCodexAdapter({
      instanceId: CODEX_DEFAULT_INSTANCE_ID,
      settings,
      environment: {},
      clientFactory: { open: () => Effect.succeed(fake.client) },
      digest: yield* Digest.Digest,
      fileSystem: yield* FileSystem.FileSystem,
      idAllocator: yield* IdAllocator.IdAllocatorV2,
      serverConfig,
      sampleUsage: yield* CodexSampleUsage.CodexSampleUsage.pipe(
        Effect.provide(CodexSampleUsage.layer),
        Effect.provideService(ServerConfig, serverConfig),
      ),
      forkQuotaIdentity: () => currentIdentity,
    });
    const runtimePolicy = ProviderAdapter.ProviderAdapterRuntimePolicy.make({
      runtimeMode: "full-access",
      interactionMode: "default",
      cwd: "/workspace",
    });
    const harness = yield* AdapterHarness.open(adapter, {
      threadId,
      providerSessionId: sessionId,
      modelSelection,
      runtimePolicy,
    });
    const thread = yield* harness.ensureThread({ threadId, modelSelection, runtimePolicy });
    const result = yield* thread.turn("Synthetic test fixture.", { runId });
    assert.equal(result.terminal.status, "failed");
    if (result.terminal.status === "failed") assert.equal(result.terminal.failure.resetAt, resetAt);
    if (mode === "stalled-account") {
      // The account RPC never returns. The existing timer and terminal must not wait for it.
      yield* Deferred.await(accountStarted);
      assert.equal(rateReads, 1);
      yield* TestClock.adjust("2 seconds");
    } else if (mode !== "other-user") yield* Deferred.await(observationStarted);
    yield* TestClock.adjust("1 millis");
    const positive = mode === "known" || mode === "unknown";
    assert.equal(
      harness.session.forkObservedOrdinaryQuotaBlock?.(threadId, runId)?.resetAt,
      positive ? resetAt : undefined,
    );
    const expectedReadCount =
      mode === "known" || mode === "other-user" || mode === "stalled-account" ? 1 : 2;
    assert.equal(rateReads, expectedReadCount);
    assert.equal(
      harness.session.forkOrdinaryQuotaRecoveryHint?.(threadId, runId, now + 2000),
      undefined,
    );
    yield* fake.controller.emitNotification("account/login/completed", { success: true });
    assert.equal(harness.session.forkObservedOrdinaryQuotaBlock?.(threadId, runId), undefined);
  }).pipe(Effect.scoped, Effect.provide(layer)),
);
