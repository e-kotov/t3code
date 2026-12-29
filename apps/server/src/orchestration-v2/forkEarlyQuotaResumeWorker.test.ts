import { assert, it } from "@effect/vitest";
import { CommandId, MessageId, ProjectId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { OrchestrationV2DomainEvent } from "@t3tools/contracts/orchestrationV2";
import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import type { ServerProvider } from "@t3tools/contracts/server";
import type * as ProviderAdapter from "@t3tools/provider-core/server/ProviderAdapter";
import { checkpointWorkspace } from "@t3tools/provider-testing/replayWorkspace";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Fiber from "effect/Fiber";
import * as Layer from "effect/Layer";
import * as Queue from "effect/Queue";
import * as Scope from "effect/Scope";
import * as Stream from "effect/Stream";
import * as TestClock from "effect/testing/TestClock";

import * as McpToolkitSupport from "../../testkit/McpToolkitSupport.ts";
import * as BackgroundPolicy from "../background/BackgroundPolicy.ts";
import * as HostPowerMonitor from "../background/HostPowerMonitor.ts";
import { ForkBackgroundUsageRead } from "../provider/forkBackgroundUsageRead.ts";
import * as ProviderRegistry from "../provider/ProviderRegistry.ts";
import * as Scheduler from "../scheduling/Scheduler.ts";
import { ClaudeProviderCapabilities } from "./Adapters/ClaudeAdapter.ts";
import * as EffectWorker from "./EffectWorker.ts";
import * as EventSink from "./EventSink.ts";
import * as EarlyQuotaResumeWorker from "./forkEarlyQuotaResumeWorker.ts";
import * as Orchestrator from "./Orchestrator.ts";
import * as ProviderAdapterRegistry from "./ProviderAdapterRegistry.ts";
import * as UsageLimitRecoveryWorker from "./UsageLimitRecoveryWorker.ts";

const driver = ProviderDriverKind.make("claudeAgent");
const instanceId = ProviderInstanceId.make("claudeAgent");
const modelSelection = { instanceId, model: "claude-test" };
const threadId = ThreadId.make("thread:early-quota");
const startedAt = DateTime.makeUnsafe("2026-12-01T09:00:00.000Z");
const resetAt = "2026-12-01T12:00:00.000Z";

it.effect.each([
  { choice: "every thread", autoResume: true, notice: "background read" },
  { choice: "this thread", autoResume: false, notice: "published change" },
] as const)(
  "resumes early once across restarts, then keeps the schedule (auto-resume for $choice, $notice)",
  ({ autoResume, notice }) =>
    Effect.gen(function* () {
      yield* TestClock.setTime(DateTime.toEpochMillis(startedAt));
      const cwd = yield* checkpointWorkspace("early-quota-resume");
      const turns: Array<McpToolkitSupport.ScriptedStartedTurn> = [];
      const adapter = McpToolkitSupport.makeScriptedProviderAdapter({
        instanceId,
        driver,
        model: modelSelection.model,
        cwd,
        capabilities: ClaudeProviderCapabilities,
        turns,
      });
      let full = true;
      let email = "person@example.com";
      const read = (checkedAt: DateTime.Utc): ServerProvider => ({
        instanceId,
        driver,
        enabled: true,
        installed: true,
        status: "ready",
        version: null,
        auth: { status: "authenticated", email },
        checkedAt: DateTime.formatIso(checkedAt),
        models: [],
        slashCommands: [],
        skills: [],
        usageLimits: {
          checkedAt: DateTime.formatIso(checkedAt),
          windows: [
            {
              id: "five_hour",
              kind: "session",
              label: "Session",
              usedPercent: full ? 100 : 0,
              resetsAt: full ? resetAt : DateTime.formatIso(DateTime.add(checkedAt, { hours: 5 })),
            },
          ],
        },
      });
      let provider = read(startedAt);
      const changes = yield* Queue.unbounded<ReadonlyArray<ServerProvider>>();
      const backgroundReads: Array<boolean> = [];
      const layerRegistry = Layer.effect(
        ProviderRegistry.ProviderRegistry,
        Effect.map(ProviderRegistry.ProviderRegistry, (registry) => ({
          ...registry,
          getProviders: Effect.sync(() => [provider]),
          streamChanges: Stream.fromQueue(changes),
          refreshUsageLimits: () =>
            Effect.gen(function* () {
              backgroundReads.push(yield* ForkBackgroundUsageRead);
              provider = read(yield* DateTime.now);
            }),
        })),
      ).pipe(Layer.provide(ProviderRegistry.layerEmpty));
      const layerBackground = BackgroundPolicy.layer.pipe(
        Layer.provide(
          Layer.effect(
            HostPowerMonitor.HostPowerMonitor,
            HostPowerMonitor.make({
              source: "unknown",
              idle: "true",
              idleSeconds: null,
              locked: "true",
              suspended: false,
              onBattery: "false",
              lowPowerMode: "false",
              thermalState: "nominal",
              stale: false,
              updatedAt: startedAt,
            }),
          ),
        ),
      );
      const sweeps = new Map<string, Effect.Effect<void>>();
      const startWorker = Effect.gen(function* () {
        const scope = yield* Scope.make();
        yield* EarlyQuotaResumeWorker.start().pipe(
          Effect.provide(Layer.merge(layerRegistry, layerBackground)),
          Scope.provide(scope),
        );
        return Scope.close(scope, Exit.void);
      });
      const layerTest = UsageLimitRecoveryWorker.layer.pipe(
        Layer.provide(
          Layer.succeed(Scheduler.Scheduler, {
            register: <E, R>(name: string, work: Effect.Effect<void, E, R>) =>
              Effect.gen(function* () {
                const context = yield* Effect.context<R>();
                sweeps.set(name, work.pipe(Effect.provideContext(context), Effect.orDie));
              }),
          }),
        ),
        Layer.provideMerge(
          McpToolkitSupport.makeMcpTestBaseLayer({
            prefix: "t3-early-quota-resume-",
            name: "early-quota-resume",
            adapterRegistry: ProviderAdapterRegistry.layerSingle(adapter),
            settings: { autoResumeLimitedThreads: autoResume, snoozeLimitedThreads: true },
          }),
        ),
      );

      yield* Effect.gen(function* () {
        const orchestrator = yield* Orchestrator.OrchestratorV2;
        const worker = yield* EffectWorker.OrchestrationEffectWorkerV2;
        const eventSink = yield* EventSink.EventSinkV2;
        const projection = orchestrator.getThreadProjection(threadId);
        const sweep = Effect.suspend(() => sweeps.get("usage-limit-recovery")!);
        const watch = (predicate: (event: OrchestrationV2DomainEvent) => boolean) =>
          eventSink
            .latestSequence()
            .pipe(
              Effect.flatMap((afterSequence) =>
                orchestrator
                  .streamDomainEventsFrom(afterSequence)
                  .pipe(
                    Stream.filter(predicate),
                    Stream.take(1),
                    Stream.runDrain,
                    Effect.forkScoped,
                  ),
              ),
            );
        // The worker reads SQLite between ticks, so step the clock and give it real time.
        const step = TestClock.adjust("1 minute").pipe(
          Effect.andThen(TestClock.withLive(Effect.sleep("2 millis"))),
          Effect.andThen(sweep),
          Effect.andThen(worker.drain()),
        );
        const stepUntil = Effect.fnUntraced(function* <E>(
          label: string,
          done: Effect.Effect<boolean, E>,
        ) {
          for (let minute = 0; minute < 90; minute += 1) {
            if (yield* done) return;
            yield* step;
          }
          assert.fail(`Timed out waiting: ${label}`);
        });
        const hitLimit = Effect.fnUntraced(function* (index: number, reset: string | null) {
          const { turn, events } = turns[index]!;
          const current = (yield* projection).providerTurns.find(
            ({ runAttemptId }) => runAttemptId === turn.attemptId,
          )!;
          const failed = yield* watch(
            (event) =>
              event.type === "run.updated" &&
              event.payload.id === turn.runId &&
              event.payload.status === "failed",
          );
          const terminal: ReadonlyArray<ProviderAdapter.ProviderAdapterEvent> = [
            {
              type: "provider_turn.updated",
              driver,
              providerTurn: { ...current, status: "failed", completedAt: yield* DateTime.now },
            },
            {
              type: "turn.terminal",
              driver,
              providerThreadId: current.providerThreadId,
              providerTurnId: current.id,
              runOrdinal: turn.runOrdinal,
              failureItemOrdinal: 1,
              status: "failed",
              failure: {
                class: "usage_limit",
                message: "Claude usage limit reached.",
                code: null,
                retryable: null,
                resetAt: reset,
              },
              threadDisposition: "reusable",
            },
          ];
          yield* Effect.forEach(terminal, (event) => Queue.offer(events, event), {
            discard: true,
          });
          yield* Fiber.join(failed);
          yield* worker.drain();
          yield* sweep;
        });

        const publish = Effect.gen(function* () {
          provider = read(yield* DateTime.now);
          yield* Queue.offer(changes, [provider]);
        });

        let stopWorker = yield* startWorker;
        yield* orchestrator.dispatch({
          type: "thread.create",
          commandId: CommandId.make("create"),
          threadId,
          projectId: ProjectId.make("project:early-quota"),
          title: "Limited",
          modelSelection,
          runtimeMode: "full-access",
          interactionMode: "default",
          branch: null,
          worktreePath: cwd,
          createdBy: "user",
          creationSource: "web",
        });
        const turnRunning = watch(
          (event) => event.type === "provider-turn.updated" && event.payload.status === "running",
        );
        const firstRunning = yield* turnRunning;
        yield* orchestrator.dispatch({
          type: "message.dispatch",
          commandId: CommandId.make("start"),
          threadId,
          messageId: MessageId.make("message:start"),
          text: "Do the work",
          attachments: [],
          dispatchMode: { type: "start_immediately" },
          createdBy: "user",
          creationSource: "web",
        });
        yield* worker.drain();
        yield* Fiber.join(firstRunning);
        yield* hitLimit(0, resetAt);
        const stopped = turns[0]!.turn.runId;
        if (!autoResume) {
          yield* orchestrator.dispatch({
            type: "thread.metadata.update",
            commandId: CommandId.make("resume-this-thread"),
            threadId,
            limitRecovery: { runId: stopped, resetAt, autoResume: true, snooze: false },
          });
        }
        const waiting = (yield* projection).thread;
        assert.deepInclude(waiting.limitRecovery, { runId: stopped, resetAt, autoResume: true });
        assert.equal(waiting.snoozedUntil != null, autoResume);
        if (!autoResume) {
          // Nothing but the schedule holds this thread, and a client can send any of these fields.
          const id = `limit-resume-early:${Date.parse(resetAt)}:forged`;
          yield* orchestrator.dispatch({
            type: "message.dispatch",
            commandId: CommandId.make(id),
            messageId: MessageId.make(id),
            threadId,
            usageLimitContinuationOfRunId: stopped,
            usageLimitRecoveryRequestId: waiting.limitRecovery!.requestId!,
            text: "Continue where you left off.",
            attachments: [],
            dispatchMode: { type: "start_immediately" },
            createdBy: "agent",
            creationSource: "server",
          });
          yield* worker.drain();
          assert.lengthOf((yield* projection).runs, 1);
        }

        // After a restart, another account's free quota says nothing about this stop.
        yield* stopWorker;
        full = false;
        email = "other@example.com";
        yield* Effect.repeat(step, { times: 2 });
        yield* publish;
        stopWorker = yield* startWorker;
        yield* Effect.repeat(step, { times: 9 });
        assert.lengthOf(turns, 1);
        assert.lengthOf(backgroundReads, 0);
        full = true;
        email = "person@example.com";
        yield* publish;
        yield* step;

        const secondRunning = yield* turnRunning;
        if (notice === "background read") {
          yield* stepUntil(
            "a read that is still full",
            Effect.sync(() => backgroundReads.length > 0),
          );
          yield* step;
          assert.lengthOf(turns, 1);
          full = false;
        } else {
          yield* Effect.repeat(step, { times: 4 });
          assert.lengthOf(turns, 1);
          full = false;
          yield* publish;
        }
        yield* stepUntil(
          "the early resume",
          Effect.sync(() => turns.length > 1),
        );
        yield* Fiber.join(secondRunning);
        assert.isBelow(DateTime.toEpochMillis(yield* DateTime.now), Date.parse(resetAt));
        assert.isTrue(backgroundReads.every(Boolean));
        const resumed = yield* projection;
        assert.isTrue(resumed.thread.snoozedUntil == null);
        assert.equal(
          resumed.runs.find((run) => run.id === turns[1]!.turn.runId)
            ?.usageLimitContinuationOfRunId,
          stopped,
        );

        // The provider refuses after a few minutes, names no reset time, and the server restarts.
        yield* Effect.repeat(step, { times: 3 });
        yield* stopWorker;
        yield* hitLimit(1, null);
        stopWorker = yield* startWorker;
        yield* stepUntil(
          "the refused attempt to wait for the original reset",
          projection.pipe(
            Effect.map(
              ({ thread: { limitRecovery } }) =>
                limitRecovery?.runId === turns[1]!.turn.runId &&
                limitRecovery.autoResume &&
                limitRecovery.resetAt === resetAt,
            ),
          ),
        );
        yield* Effect.repeat(step, { times: 19 });
        assert.lengthOf(turns, 2);

        yield* TestClock.setTime(Date.parse(resetAt) + 1_000);
        yield* sweep;
        yield* worker.drain();
        yield* stepUntil(
          "the scheduled resume",
          Effect.sync(() => turns.length > 2),
        );
        assert.lengthOf(turns, 3);
        yield* stopWorker;
      }).pipe(Effect.provide(layerTest));
    }),
);
