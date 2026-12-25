import * as NodeSqlite from "node:sqlite";

import { assert, describe, it } from "@effect/vitest";
import { ProviderSessionId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ModelSelection } from "@t3tools/contracts/modelSelection";
import { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { makeAcpAdapter } from "@t3tools/provider-acp/server/adapter";
import {
  defaultAcpInitializeResult,
  makeFakeAcpRuntime,
  type FakeAcpRuntimeController,
} from "@t3tools/provider-acp/testing";
import type * as ProviderContinuationRequests from "@t3tools/provider-core/server/ProviderContinuationRequests";
import * as ProviderHost from "@t3tools/provider-core/server/ProviderHost";
import * as AdapterHarness from "@t3tools/provider-testing/adapterHarness";
import { resolveSelfInvocation } from "@t3tools/shared/nodeRuntime";
import * as SecureRandom from "effect/crypto/SecureRandom";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Queue from "effect/Queue";
import * as TestClock from "effect/testing/TestClock";
import type * as EffectAcpSchema from "effect-acp/compat";
import type * as EffectAcpErrors from "effect-acp/errors";

import { normalizeAntigravitySessionUpdate } from "../../provider/acp/AntigravityProtocol.ts";
import {
  type AntigravityAdapterOptions,
  makeAntigravityAcpAdapterFlavor,
} from "./AntigravityAdapter.ts";

const layerSession = AdapterHarness.testLayer();
const SESSION_ID = "mock-session-1";
const END_TURN = { stopReason: "end_turn" as const };
const AGY_USAGE = { sessionUpdate: "usage_update", used: 9000, size: 1048576 } as const;
const CONTINUATION = { createdBy: "agent" as const, creationSource: "provider" as const };

const AGY_MODELS = [
  { modelId: "gemini-test-low", name: "Gemini Test Low" },
  { modelId: "gemini-test-high", name: "Gemini Test High" },
] as const;

const agyInit = (version = "1.6.4") =>
  defaultAcpInitializeResult({
    agentInfo: { name: "Antigravity ACP Server", version },
    agentCapabilities: {
      loadSession: true,
      sessionCapabilities: { resume: {} },
      promptCapabilities: { image: true, audio: false, embeddedContext: true },
    },
  });

const msg = (text: string): EffectAcpSchema.SessionUpdate => ({
  sessionUpdate: "agent_message_chunk",
  content: { type: "text", text },
});

const cmdDone = (cmd: Record<string, unknown>, output = "Command exited with code 0.") =>
  ({
    sessionUpdate: "tool_call_update",
    ...cmd,
    status: "completed",
    rawOutput: { output, exit_code: 0 },
  }) as EffectAcpSchema.SessionUpdate;

const makeProfile = Effect.fn("forkDetach.makeProfile")(function* (prefix = "t3-agy-fork-detach-") {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const dir = yield* fileSystem.makeTempDirectoryScoped({ prefix });
  const conversationsDir = path.join(dir, "antigravity-acp", "conversations");
  yield* fileSystem.makeDirectory(conversationsDir, { recursive: true });
  const dbPath = path.join(conversationsDir, `${SESSION_ID}.db`);

  const writePlannerStep = (
    index: number,
    options?: { readonly status?: number; readonly withToolCall?: boolean },
  ) =>
    Effect.sync(() => {
      const varint = (value: number) => {
        const bytes: number[] = [];
        let rem = value;
        do {
          let byte = rem & 0x7f;
          rem >>>= 7;
          if (rem > 0) byte |= 0x80;
          bytes.push(byte);
        } while (rem > 0);
        return Buffer.from(bytes);
      };
      const field = (fieldNumber: number, body: Uint8Array) =>
        Buffer.concat([varint((fieldNumber << 3) | 2), varint(body.length), body]);
      const body = options?.withToolCall
        ? Buffer.concat([
            field(1, Buffer.from("Running tool.")),
            field(7, field(1, Buffer.from("call_1"))),
          ])
        : field(1, Buffer.from("Final reply."));
      const db = new NodeSqlite.DatabaseSync(dbPath);
      try {
        db.exec(
          "CREATE TABLE IF NOT EXISTS steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, step_format INTEGER, step_payload BLOB)",
        );
        db.prepare("INSERT INTO steps VALUES (?, ?, ?, ?, ?)").run(
          index,
          15,
          options?.status ?? 3,
          0,
          field(20, body),
        );
      } finally {
        db.close();
      }
    });

  return { dir, writePlannerStep };
});

const openDetachHarness = Effect.fn("forkDetach.openHarness")(function* (options: {
  readonly profileDirectory: string;
  readonly initialToolCalls: ReadonlyArray<EffectAcpSchema.SessionUpdate>;
  readonly holdsFirstPrompt?: boolean;
  readonly firstPromptResponse?: EffectAcpSchema.PromptResponse;
  readonly onFinalReplyChecked?: (isFinal: boolean) => Effect.Effect<void>;
  readonly onFollowUpPrompt?: (input: {
    readonly attempt: number;
    readonly send: (
      update: EffectAcpSchema.SessionUpdate,
    ) => Effect.Effect<void, EffectAcpErrors.AcpError>;
  }) => Effect.Effect<EffectAcpSchema.PromptResponse | undefined, EffectAcpErrors.AcpError>;
}) {
  const instanceId = ProviderInstanceId.make("antigravity-fork-detach-test");
  const threadId = ThreadId.make("thread-antigravity-fork-detach-test");
  const selfInvocation = yield* resolveSelfInvocation();
  const offers: Array<ProviderContinuationRequests.ProviderContinuationRequest> = [];
  const controllers: Array<FakeAcpRuntimeController> = [];
  const promptCallbacks = yield* Queue.unbounded<void>();
  const steered = yield* Deferred.make<void>();
  const releaseSteer = yield* Deferred.make<void>();
  let promptCount = 0;
  let spawnCount = 0;

  const adapterOptions: AntigravityAdapterOptions = {
    instanceId,
    selfInvocation,
    profileDirectory: options.profileDirectory,
    withProcess: (_stop, task) => task,
    defaultModel: Effect.undefined,
    models: Effect.succeed([
      { slug: "gemini-4-neon", name: "Gemini 4 Neon", isCustom: false, capabilities: null },
    ]),
    continuationRequests: {
      offer: (request) =>
        Effect.sync(() => {
          offers.push(request);
        }),
    },
    makeRuntime: (runtimeInput) =>
      Effect.gen(function* () {
        spawnCount += 1;
        const fake = yield* makeFakeAcpRuntime({
          sessionId: SESSION_ID,
          initializeResult: agyInit(),
          configOptions: [
            {
              id: "model",
              name: "Model",
              category: "model",
              type: "select",
              currentValue: "gemini-test-low",
              options: AGY_MODELS.map((m) => ({ value: m.modelId, name: m.name })),
            },
          ],
          modes: {
            currentModeId: "default",
            availableModes: [{ id: "default", name: "Default" }],
          },
          models: { currentModelId: "gemini-test-low", availableModels: [...AGY_MODELS] },
          onPrompt: Effect.fn("forkDetach.onPrompt")(function* (_payload, _promptOptions, ctrl) {
            const emitNorm = (update: EffectAcpSchema.SessionUpdate) =>
              ctrl.emitSessionUpdate(
                normalizeAntigravitySessionUpdate({ sessionId: SESSION_ID, update }).update,
              );
            promptCount += 1;
            if (promptCount > 1) {
              yield* Deferred.succeed(steered, undefined);
              if (options.onFollowUpPrompt) {
                const handled = yield* options.onFollowUpPrompt({
                  attempt: promptCount - 1,
                  send: emitNorm,
                });
                if (handled !== undefined) return handled;
              }
              yield* Deferred.await(releaseSteer);
              return END_TURN;
            }
            for (const update of options.initialToolCalls) yield* emitNorm(update);
            yield* emitNorm(msg("Watcher started."));
            if (options.holdsFirstPrompt !== false) yield* Deferred.await(steered);
            return options.firstPromptResponse ?? END_TURN;
          }),
        });
        controllers.push(fake.controller);
        yield* Effect.addFinalizer(() => fake.controller.close());
        return fake.attach(runtimeInput);
      }),
  };

  const baseFlavor = makeAntigravityAcpAdapterFlavor({
    ...adapterOptions,
    random: yield* SecureRandom.SecureRandom,
    fileSystem: yield* FileSystem.FileSystem,
    path: yield* Path.Path,
    host: yield* ProviderHost.ProviderHost,
  });
  const flavor =
    options.onFinalReplyChecked === undefined || baseFlavor.latestStepIsFinalReply === undefined
      ? baseFlavor
      : {
          ...baseFlavor,
          latestStepIsFinalReply: (sessionId: string) =>
            baseFlavor.latestStepIsFinalReply!(sessionId).pipe(
              Effect.tap((isFinal) => options.onFinalReplyChecked!(isFinal)),
            ),
        };

  const adapter = yield* makeAcpAdapter({
    instanceId,
    selfInvocation,
    flavor,
    continuationRequests: adapterOptions.continuationRequests!,
    testHooks: {
      afterPromptCallback: () => Queue.offer(promptCallbacks, undefined),
    },
  });

  const modelSelection: ModelSelection = { instanceId, model: "gemini-test-low" };
  const harness = yield* AdapterHarness.open(adapter, {
    threadId,
    providerSessionId: ProviderSessionId.make("provider-session-antigravity-fork-detach"),
    modelSelection,
    runtimeMode: "full-access",
    interactionMode: "default",
  });
  const thread = yield* harness.ensureThread();
  const send = (update: EffectAcpSchema.SessionUpdate) =>
    controllers
      .at(-1)!
      .emitSessionUpdate(
        normalizeAntigravitySessionUpdate({ sessionId: SESSION_ID, update }).update,
      );

  return {
    harness,
    thread,
    offers,
    promptCallbacks,
    releaseFirstPrompt: Deferred.succeed(steered, undefined).pipe(Effect.asVoid),
    send,
    controller: () => controllers.at(-1)!,
    spawnCount: () => spawnCount,
  };
});

describe("Antigravity fork settled-turn and one-shot timer detach", () => {
  const firstWatcher = {
    toolCallId: "call_watcher_1",
    kind: "execute",
    title: "watch control repo",
    rawInput: { CommandLine: "watch.sh", WaitMsBeforeAsync: 10000 },
  } as const;

  const secondWatcher = {
    toolCallId: "call_watcher_2",
    kind: "execute",
    title: "watch control repo #2",
    rawInput: { CommandLine: "watch2.sh", WaitMsBeforeAsync: 10000 },
  } as const;

  const oneShotTimer = {
    toolCallId: "call_timer_1",
    kind: "other",
    title: "Run schedule",
    rawInput: { DurationSeconds: 10800, Prompt: "Check status.", TimerCondition: "any" },
  } as const;

  it.effect(
    "detaches a background command started during a continuation wake in ~10s, even with chatty progress, and wakes when it exits",
    () =>
      Effect.gen(function* () {
        const profile = yield* makeProfile("t3-agy-cont-detach-");
        const followUpUsageSent = yield* Deferred.make<void>();
        const agy = yield* openDetachHarness({
          profileDirectory: profile.dir,
          initialToolCalls: [
            { sessionUpdate: "tool_call", ...firstWatcher, status: "in_progress" },
          ],
          onFollowUpPrompt: ({ send }) =>
            Effect.gen(function* () {
              yield* send(msg("Queued follow-up answered."));
              yield* profile.writePlannerStep(2, { status: 3 });
              yield* send(AGY_USAGE);
              yield* Deferred.succeed(followUpUsageSent, undefined);
              return undefined;
            }),
        });

        const turn1 = yield* agy.thread.startTurn("start supervisor");
        yield* agy.harness.awaitEventOf(
          "turn_item.updated",
          (event) => event.turnItem.type === "assistant_message",
        );
        yield* profile.writePlannerStep(0, { status: 3 });
        yield* agy.send(AGY_USAGE);
        yield* TestClock.adjust("11 seconds");
        assert.equal((yield* turn1.awaitTerminal()).status, "completed");

        yield* agy.send(cmdDone(firstWatcher));
        yield* agy.harness.awaitEventOf(
          "turn_item.updated",
          (event) =>
            event.turnItem.nativeItemRef?.nativeId === firstWatcher.toolCallId &&
            event.turnItem.status === "completed",
        );
        assert.lengthOf(agy.offers, 1);
        yield* agy.offers[0]!.dispatchIfCurrent!(Effect.void);

        const wake = yield* agy.thread.startTurn("wake", CONTINUATION);
        yield* agy.send({
          sessionUpdate: "tool_call",
          ...secondWatcher,
          status: "in_progress",
        } as EffectAcpSchema.SessionUpdate);
        yield* agy.send(msg("Watcher restarted. Standing by."));
        yield* profile.writePlannerStep(1, { status: 3 });
        yield* agy.send(AGY_USAGE);

        // Chatty progress on the watcher must not reset the 10s settled detach timer.
        yield* TestClock.adjust("4 seconds");
        yield* agy.send({
          sessionUpdate: "tool_call_update",
          ...secondWatcher,
          status: "in_progress",
          rawOutput: { output: "poll tick 1" },
        } as EffectAcpSchema.SessionUpdate);
        yield* TestClock.adjust("4 seconds");
        yield* agy.send({
          sessionUpdate: "tool_call_update",
          ...secondWatcher,
          status: "in_progress",
          rawOutput: { output: "poll tick 2" },
        } as EffectAcpSchema.SessionUpdate);
        yield* TestClock.adjust("3 seconds");

        assert.equal((yield* wake.awaitTerminal()).status, "completed");
        assert.equal(agy.controller().cancels(), 0);
        assert.equal(agy.spawnCount(), 1);
        assert.deepEqual(
          agy.harness.eventsOf("provider_thread.updated").at(-1)?.providerThread
            .pendingBackgroundTasks,
          [
            {
              taskId: secondWatcher.toolCallId,
              kind: "command",
              description: secondWatcher.rawInput.CommandLine,
              awaited: true,
            },
          ],
        );

        // Chatty progress on an already-detached watcher must not abort a later turn's 10s detach.
        const followUp = yield* agy.thread.startTurn("status check");
        yield* Deferred.await(followUpUsageSent);
        yield* TestClock.adjust("4 seconds");
        yield* agy.send({
          sessionUpdate: "tool_call_update",
          ...secondWatcher,
          status: "in_progress",
          rawOutput: { output: "poll tick 3 while followUp verifies" },
        } as EffectAcpSchema.SessionUpdate);
        yield* TestClock.adjust("7 seconds");
        assert.equal((yield* followUp.awaitTerminal()).status, "completed");
        assert.equal(agy.spawnCount(), 1);

        // When the detached second watcher later exits, it offers a new continuation wake.
        yield* agy.send(cmdDone(secondWatcher));
        yield* agy.harness.awaitEventOf(
          "turn_item.updated",
          (event) =>
            event.turnItem.nativeItemRef?.nativeId === secondWatcher.toolCallId &&
            event.turnItem.status === "completed",
        );
        assert.lengthOf(agy.offers, 2);
      }).pipe(Effect.provide(layerSession)),
  );

  it.effect(
    "detaches a continuation turn whose watcher, reply, and usage_update were buffered before the wake turn started",
    () =>
      Effect.gen(function* () {
        const profile = yield* makeProfile("t3-agy-cont-buffered-");
        const agy = yield* openDetachHarness({
          profileDirectory: profile.dir,
          initialToolCalls: [
            { sessionUpdate: "tool_call", ...firstWatcher, status: "in_progress" },
          ],
        });

        const turn1 = yield* agy.thread.startTurn("start supervisor");
        yield* agy.harness.awaitEventOf(
          "turn_item.updated",
          (event) => event.turnItem.type === "assistant_message",
        );
        yield* profile.writePlannerStep(0, { status: 3 });
        yield* agy.send(AGY_USAGE);
        yield* TestClock.adjust("11 seconds");
        assert.equal((yield* turn1.awaitTerminal()).status, "completed");

        // All wake events arrive before the continuation turn starts and are replayed from wakeBuffer.
        yield* agy.send(cmdDone(firstWatcher));
        yield* agy.harness.awaitEventOf(
          "turn_item.updated",
          (event) =>
            event.turnItem.nativeItemRef?.nativeId === firstWatcher.toolCallId &&
            event.turnItem.status === "completed",
        );
        yield* agy.send({
          sessionUpdate: "tool_call",
          ...secondWatcher,
          status: "in_progress",
        } as EffectAcpSchema.SessionUpdate);
        yield* agy.send(msg("Buffered restart reply."));
        yield* profile.writePlannerStep(1, { status: 3 });
        yield* agy.send(AGY_USAGE);

        assert.lengthOf(agy.offers, 1);
        yield* agy.offers[0]!.dispatchIfCurrent!(Effect.void);
        const wake = yield* agy.thread.startTurn("wake", CONTINUATION);
        yield* TestClock.adjust("11 seconds");
        assert.equal((yield* wake.awaitTerminal()).status, "completed");
        assert.equal(agy.spawnCount(), 1);
        assert.deepEqual(
          agy.harness.eventsOf("provider_thread.updated").at(-1)?.providerThread
            .pendingBackgroundTasks,
          [
            {
              taskId: secondWatcher.toolCallId,
              kind: "command",
              description: secondWatcher.rawInput.CommandLine,
              awaited: true,
            },
          ],
        );
      }).pipe(Effect.provide(layerSession)),
  );

  it.effect(
    "does not detach a continuation turn when the latest native planner step still has pending tool calls",
    () =>
      Effect.gen(function* () {
        const profile = yield* makeProfile("t3-agy-cont-toolcall-");
        const probeResult = yield* Deferred.make<boolean>();
        const agy = yield* openDetachHarness({
          profileDirectory: profile.dir,
          initialToolCalls: [
            { sessionUpdate: "tool_call", ...firstWatcher, status: "in_progress" },
          ],
          onFinalReplyChecked: (isFinal) =>
            Deferred.succeed(probeResult, isFinal).pipe(Effect.asVoid),
        });

        const turn1 = yield* agy.thread.startTurn("start supervisor");
        yield* agy.harness.awaitEventOf(
          "turn_item.updated",
          (event) => event.turnItem.type === "assistant_message",
        );
        yield* profile.writePlannerStep(0, { status: 3 });
        yield* agy.send(AGY_USAGE);
        yield* TestClock.adjust("11 seconds");
        assert.equal((yield* turn1.awaitTerminal()).status, "completed");

        yield* agy.send(cmdDone(firstWatcher));
        yield* agy.harness.awaitEventOf(
          "turn_item.updated",
          (event) =>
            event.turnItem.nativeItemRef?.nativeId === firstWatcher.toolCallId &&
            event.turnItem.status === "completed",
        );
        yield* agy.offers[0]!.dispatchIfCurrent!(Effect.void);
        yield* agy.thread.startTurn("wake", CONTINUATION);
        yield* agy.send({
          sessionUpdate: "tool_call",
          ...secondWatcher,
          status: "in_progress",
        } as EffectAcpSchema.SessionUpdate);
        yield* agy.send(msg("Checking next step."));
        yield* profile.writePlannerStep(1, { status: 3, withToolCall: true });
        yield* agy.send(AGY_USAGE);

        yield* TestClock.adjust("11 seconds");
        assert.isFalse(yield* Deferred.await(probeResult));
        yield* Effect.yieldNow;
        assert.lengthOf(agy.harness.terminals(), 1);
      }).pipe(Effect.provide(layerSession)),
  );

  it.effect(
    "detaches a one-shot schedule timer on both prompt and continuation turns, awaits it past 30 minutes, and releases it after duration + hold if lost",
    () =>
      Effect.gen(function* () {
        const profile = yield* makeProfile("t3-agy-timer-detach-");
        const secondTimer = {
          toolCallId: "call_timer_2",
          kind: "other",
          title: "Run schedule",
          rawInput: { DurationSeconds: 7200, Prompt: "Recheck later.", TimerCondition: "any" },
        } as const;
        const agy = yield* openDetachHarness({
          profileDirectory: profile.dir,
          initialToolCalls: [
            { sessionUpdate: "tool_call", ...oneShotTimer, status: "in_progress" },
          ],
        });

        const turn1 = yield* agy.thread.startTurn("arm timer");
        yield* agy.harness.awaitEventOf(
          "turn_item.updated",
          (event) => event.turnItem.type === "assistant_message",
        );
        // A follow-up tool_call_update omitting rawInput must preserve DurationSeconds.
        yield* agy.send({
          sessionUpdate: "tool_call_update",
          toolCallId: oneShotTimer.toolCallId,
          status: "in_progress",
        } as EffectAcpSchema.SessionUpdate);
        yield* profile.writePlannerStep(0, { status: 3 });
        yield* agy.send(AGY_USAGE);
        yield* TestClock.adjust("11 seconds");
        assert.equal((yield* turn1.awaitTerminal()).status, "completed");
        assert.equal(agy.controller().cancels(), 0);
        // Release turn 1's wire prompt so `hasPendingBackgroundWork` below reflects only the timers.
        yield* agy.releaseFirstPrompt;
        yield* Queue.take(agy.promptCallbacks);

        // Timers stay awaited past the 30-minute command hold and do not count as detached shell commands.
        yield* TestClock.adjust("2 hours");
        yield* Effect.yieldNow;
        assert.deepEqual(
          agy.harness.eventsOf("provider_thread.updated").at(-1)?.providerThread
            .pendingBackgroundTasks,
          [
            {
              taskId: oneShotTimer.toolCallId,
              kind: "background_task",
              description: oneShotTimer.title,
              awaited: true,
            },
          ],
        );
        assert.isTrue(yield* agy.harness.session.hasPendingBackgroundWork!);
        assert.isFalse(yield* agy.harness.session.hasRunningDetachedCommand!);

        // Timer fires, wakes a continuation turn that arms a second one-shot timer, which also detaches.
        yield* agy.send({
          sessionUpdate: "tool_call_update",
          ...oneShotTimer,
          status: "completed",
        } as EffectAcpSchema.SessionUpdate);
        yield* agy.harness.awaitEventOf(
          "turn_item.updated",
          (event) =>
            event.turnItem.nativeItemRef?.nativeId === oneShotTimer.toolCallId &&
            event.turnItem.status === "completed",
        );
        assert.lengthOf(agy.offers, 1);
        yield* agy.offers[0]!.dispatchIfCurrent!(Effect.void);

        const wake = yield* agy.thread.startTurn("wake", CONTINUATION);
        yield* agy.send({
          sessionUpdate: "tool_call",
          ...secondTimer,
          status: "in_progress",
        } as EffectAcpSchema.SessionUpdate);
        yield* agy.send(msg("Armed next timer."));
        yield* profile.writePlannerStep(1, { status: 3 });
        yield* agy.send(AGY_USAGE);
        yield* TestClock.adjust("11 seconds");
        assert.equal((yield* wake.awaitTerminal()).status, "completed");

        // Still awaited before its 2-hour duration elapses.
        yield* TestClock.adjust("1 hour");
        yield* Effect.yieldNow;
        assert.deepEqual(
          agy.harness.eventsOf("provider_thread.updated").at(-1)?.providerThread
            .pendingBackgroundTasks,
          [
            {
              taskId: secondTimer.toolCallId,
              kind: "background_task",
              description: secondTimer.title,
              awaited: true,
            },
          ],
        );
        assert.isTrue(yield* agy.harness.session.hasPendingBackgroundWork!);

        // If the timer's completion is lost, it releases after DurationSeconds (2h) + hold (30m).
        yield* TestClock.adjust("2 hours");
        yield* Effect.yieldNow;
        assert.deepEqual(
          agy.harness.eventsOf("provider_thread.updated").at(-1)?.providerThread
            .pendingBackgroundTasks,
          [],
        );
        assert.isFalse(yield* agy.harness.session.hasPendingBackgroundWork!);
        assert.equal(agy.spawnCount(), 1);
      }).pipe(Effect.provide(layerSession)),
  );

  it.effect(
    "rechecks and detaches a continuation timer when the final native step lands after the first check",
    () =>
      Effect.gen(function* () {
        const profile = yield* makeProfile("t3-agy-timer-recheck-");
        const firstProbe = yield* Deferred.make<boolean>();
        const agy = yield* openDetachHarness({
          profileDirectory: profile.dir,
          initialToolCalls: [
            { sessionUpdate: "tool_call", ...firstWatcher, status: "in_progress" },
          ],
          onFinalReplyChecked: (isFinal) =>
            Deferred.succeed(firstProbe, isFinal).pipe(Effect.asVoid),
        });

        const turn1 = yield* agy.thread.startTurn("start supervisor");
        yield* agy.harness.awaitEventOf(
          "turn_item.updated",
          (event) => event.turnItem.type === "assistant_message",
        );
        yield* profile.writePlannerStep(0, { status: 3 });
        yield* agy.send(AGY_USAGE);
        yield* TestClock.adjust("11 seconds");
        assert.equal((yield* turn1.awaitTerminal()).status, "completed");

        yield* agy.send(cmdDone(firstWatcher));
        yield* agy.harness.awaitEventOf(
          "turn_item.updated",
          (event) =>
            event.turnItem.nativeItemRef?.nativeId === firstWatcher.toolCallId &&
            event.turnItem.status === "completed",
        );
        yield* agy.offers[0]!.dispatchIfCurrent!(Effect.void);
        const wake = yield* agy.thread.startTurn("wake", CONTINUATION);
        yield* agy.send({
          sessionUpdate: "tool_call",
          ...oneShotTimer,
          status: "in_progress",
        } as EffectAcpSchema.SessionUpdate);
        yield* agy.send(msg("Armed timer."));
        // Simulate a late SQLite flush: head step still shows pending tool calls at the first check.
        yield* profile.writePlannerStep(1, { status: 3, withToolCall: true });
        yield* agy.send(AGY_USAGE);

        yield* TestClock.adjust("11 seconds");
        assert.isFalse(yield* Deferred.await(firstProbe));
        assert.lengthOf(agy.harness.terminals(), 1);

        // Once the final reply flushes, the bounded recheck detaches the one-shot timer.
        yield* profile.writePlannerStep(2, { status: 3 });
        yield* TestClock.adjust("10 seconds");
        assert.equal((yield* wake.awaitTerminal()).status, "completed");
        assert.deepEqual(
          agy.harness.eventsOf("provider_thread.updated").at(-1)?.providerThread
            .pendingBackgroundTasks,
          [
            {
              taskId: oneShotTimer.toolCallId,
              kind: "background_task",
              description: oneShotTimer.title,
              awaited: true,
            },
          ],
        );
      }).pipe(Effect.provide(layerSession)),
  );

  it.effect(
    "does not detach an early-settled cancelled turn while a command is still running",
    () =>
      Effect.gen(function* () {
        const profile = yield* makeProfile("t3-agy-cancelled-no-detach-");
        const agy = yield* openDetachHarness({
          profileDirectory: profile.dir,
          holdsFirstPrompt: false,
          firstPromptResponse: { stopReason: "cancelled" },
          initialToolCalls: [
            { sessionUpdate: "tool_call", ...firstWatcher, status: "in_progress" },
          ],
        });

        yield* profile.writePlannerStep(0, { status: 3 });
        yield* agy.thread.startTurn("start watcher");
        yield* agy.harness.awaitEventOf(
          "turn_item.updated",
          (event) => event.turnItem.type === "assistant_message",
        );
        yield* agy.send(AGY_USAGE);
        yield* TestClock.adjust("15 seconds");
        assert.lengthOf(agy.harness.terminals(), 0);
      }).pipe(Effect.provide(layerSession)),
  );

  it.effect("does not detach recurring cron schedules as one-shot timers", () =>
    Effect.gen(function* () {
      const profile = yield* makeProfile("t3-agy-cron-no-detach-");
      const cronTimer = {
        toolCallId: "call_cron_1",
        kind: "other",
        title: "Run schedule",
        rawInput: { CronExpression: "*/5 * * * *", Prompt: "Poll every 5m." },
      } as const;
      const agy = yield* openDetachHarness({
        profileDirectory: profile.dir,
        initialToolCalls: [{ sessionUpdate: "tool_call", ...cronTimer, status: "in_progress" }],
      });

      yield* agy.thread.startTurn("arm cron");
      yield* agy.harness.awaitEventOf(
        "turn_item.updated",
        (event) => event.turnItem.type === "assistant_message",
      );
      yield* profile.writePlannerStep(0, { status: 3 });
      yield* agy.send(AGY_USAGE);
      yield* TestClock.adjust("2 minutes");
      assert.lengthOf(agy.harness.terminals(), 0);
    }).pipe(Effect.provide(layerSession)),
  );
});
