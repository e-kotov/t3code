import { expect, it } from "@effect/vitest";
import {
  CommandId,
  EventId,
  MessageId,
  NodeId,
  ProjectId,
  ProviderThreadId,
  ProviderTurnId,
  RunId,
  ScheduledTaskId,
  ThreadId,
} from "@t3tools/contracts/baseSchemas";
import type { OrchestrationV2Command } from "@t3tools/contracts/orchestrationV2";
import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { type ScheduledTask, ScheduledTaskError } from "@t3tools/contracts/scheduledTask";
import {
  DEFAULT_SERVER_SETTINGS,
  type ServerSettings as Settings,
  ServerSettingsError,
  type ServerSettingsPatch,
} from "@t3tools/contracts/settings";
import * as DateTime from "effect/DateTime";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Fiber from "effect/Fiber";
import * as Layer from "effect/Layer";
import * as Scope from "effect/Scope";
import * as Stream from "effect/Stream";
import * as TestClock from "effect/testing/TestClock";
import * as Tracer from "effect/Tracer";
import {
  ProviderAdapterTurnStartError,
  ProviderCompactionUnsupportedError,
} from "@t3tools/provider-core/server/ProviderAdapter";
import { makeProviderFailure } from "@t3tools/provider-core/server/failure";

import { idleCompactionStartOutcome } from "./IdleCompactionOutcome.ts";
import { type IdleCompactionRecords } from "./IdleCompaction.ts";

import { applyServerSettingsPatch } from "@t3tools/shared/serverSettings";
import { machineIdlePolicy } from "@t3tools/shared/threadCachePolicy";
import * as ScheduledTaskService from "../scheduledTasks/ScheduledTaskService.ts";
import * as ServerSettings from "../serverSettings.ts";
import * as EventSink from "./EventSink.ts";
import * as IdleCompactionService from "./IdleCompactionService.ts";
import * as Orchestrator from "./Orchestrator.ts";
import * as ProjectionStore from "./ProjectionStore.ts";
import * as ProviderAdapterRegistry from "./ProviderAdapterRegistry.ts";
import * as ProviderReplayHarness from "../../testkit/ProviderReplayHarness.ts";
import * as SqlitePersistence from "../persistence/Sqlite.ts";
import {
  backgroundCacheCommandAllowed,
  checkBackgroundCachePolicy,
  isBackgroundCacheCommand,
  makeIdleCompactionDispatch,
} from "./ThreadCachePolicyDispatch.ts";

const NOW_MS = Date.parse("2026-10-19T12:00:00.000Z");
const MINUTE_MS = 60_000;
const at = (offset = 0) => DateTime.makeUnsafe(NOW_MS + offset);
const threadId = ThreadId.make("idle-thread");
const runId = RunId.make("run-1");
const instanceId = ProviderInstanceId.make("claudeAgent");
const providerThreadId = ProviderThreadId.make("provider-thread");
const modelSelection = { instanceId, model: "claude-opus-5-5" };

function records(
  usage: { readonly usedTokens?: number; readonly cacheExpiresInMs?: number } = {},
): { -readonly [Key in keyof IdleCompactionRecords]: IdleCompactionRecords[Key] } {
  const messageId = MessageId.make("message-1");
  const nodeId = NodeId.make("root-node");
  return {
    thread: {
      id: threadId,
      projectId: ProjectId.make("project"),
      title: "Idle thread",
      createdBy: "user",
      creationSource: "web",
      providerInstanceId: instanceId,
      modelSelection,
      runtimeMode: "full-access",
      interactionMode: "default",
      branch: null,
      worktreePath: null,
      activeProviderThreadId: providerThreadId,
      lineage: { rootThreadId: threadId, parentThreadId: null, relationshipToParent: null },
      forkedFrom: null,
      createdAt: at(-MINUTE_MS),
      updatedAt: at(),
      archivedAt: null,
      settledOverride: null,
      settledAt: null,
      lastVisitedAt: at(),
      deletedAt: null,
    },
    runs: [
      {
        id: runId,
        threadId,
        ordinal: 1,
        providerInstanceId: instanceId,
        modelSelection,
        providerThreadId,
        userMessageId: messageId,
        rootNodeId: nodeId,
        activeAttemptId: null,
        status: "completed",
        requestedAt: at(-MINUTE_MS),
        startedAt: at(-MINUTE_MS),
        completedAt: at(),
        checkpointId: null,
        contextHandoffId: null,
      },
    ],
    messages: [
      {
        id: messageId,
        threadId,
        runId,
        nodeId,
        role: "user",
        text: "Explain this code",
        attachments: [],
        streaming: false,
        createdBy: "user",
        creationSource: "web",
        createdAt: at(-MINUTE_MS),
        updatedAt: at(-MINUTE_MS),
      },
    ],
    providerThreads: [
      {
        id: providerThreadId,
        driver: ProviderDriverKind.make("claudeAgent"),
        providerInstanceId: instanceId,
        providerSessionId: null,
        appThreadId: threadId,
        ownerNodeId: nodeId,
        nativeThreadRef: null,
        nativeConversationHeadRef: null,
        status: "idle",
        firstRunOrdinal: 1,
        lastRunOrdinal: 1,
        handoffIds: [],
        forkedFrom: null,
        pendingBackgroundTasks: [],
        createdAt: at(-MINUTE_MS),
        updatedAt: at(),
      },
    ],
    providerTurns: [
      {
        id: ProviderTurnId.make("provider-turn-1"),
        providerThreadId,
        nodeId,
        runAttemptId: null,
        nativeTurnRef: null,
        ordinal: 1,
        status: "completed",
        startedAt: at(-MINUTE_MS),
        completedAt: at(),
        tokenUsage: {
          usedTokens: usage.usedTokens ?? 250_000,
          cachedInputTokens: 120_000,
          ...(usage.cacheExpiresInMs === undefined
            ? {}
            : { promptCacheExpiresAt: DateTime.formatIso(at(usage.cacheExpiresInMs)) }),
          updatedAt: DateTime.formatIso(at()),
        },
      },
    ],
    runtimeRequests: [],
    turnItems: [],
    contextTransfers: [],
  };
}

function compactCommand(): Extract<OrchestrationV2Command, { type: "message.dispatch" }> {
  return {
    type: "message.dispatch",
    commandId: CommandId.make(`server:idle-compact:${threadId}:${runId}`),
    threadId,
    messageId: MessageId.make("compact"),
    text: "/compact",
    attachments: [],
    createdBy: "agent",
    creationSource: "server",
    dispatchMode: { type: "start_immediately" },
  };
}

it("rejects an already armed compaction after switching to Warm or Off, and accepts it when Compact overrides global Off", () => {
  const projection = records({ cacheExpiresInMs: MINUTE_MS });
  const command = compactCommand();
  for (const [policy, allowed] of [
    ["default", false],
    ["warm", false],
    ["compact", true],
    ["off", false],
  ] as const) {
    const settings = applyServerSettingsPatch(DEFAULT_SERVER_SETTINGS, {
      idleCompaction: "off",
      threadCachePolicies: { [threadId]: policy },
    });
    expect(backgroundCacheCommandAllowed(settings, projection, command, NOW_MS)).toBe(allowed);
  }
});

it("rejects stale compaction windows, pending user messages, settled or snoozed threads and different providers", () => {
  const settings = applyServerSettingsPatch(DEFAULT_SERVER_SETTINGS, {
    threadCachePolicies: { [threadId]: "compact" },
  });
  const command = compactCommand();
  const projection = records({ cacheExpiresInMs: MINUTE_MS });
  expect(backgroundCacheCommandAllowed(settings, projection, command, NOW_MS)).toBe(true);
  expect(backgroundCacheCommandAllowed(settings, projection, command, NOW_MS + 2 * MINUTE_MS)).toBe(
    false,
  );
  expect(
    backgroundCacheCommandAllowed(
      settings,
      records({ cacheExpiresInMs: 10 * MINUTE_MS }),
      command,
      NOW_MS,
    ),
  ).toBe(false);
  for (const changed of [
    {
      ...projection,
      runs: [...projection.runs, { ...projection.runs[0]!, status: "queued" as const, ordinal: 2 }],
    },
    { ...projection, thread: { ...projection.thread, settledOverride: "settled" as const } },
    { ...projection, thread: { ...projection.thread, snoozedUntil: at(MINUTE_MS) } },
    {
      ...projection,
      providerThreads: [
        { ...projection.providerThreads[0]!, driver: ProviderDriverKind.make("codex") },
      ],
    },
  ])
    expect(backgroundCacheCommandAllowed(settings, changed, command, NOW_MS)).toBe(false);
});

it("blocks a warm action queued before a policy change, while leaving ordinary user messages alone", () => {
  const projection = records({ cacheExpiresInMs: MINUTE_MS });
  const command = {
    ...compactCommand(),
    commandId: CommandId.make(`command:cache-warm:${threadId}:window`),
  };
  expect(isBackgroundCacheCommand(command)).toBe(true);
  for (const policy of ["default", "warm", "compact", "off"] as const) {
    const settings = applyServerSettingsPatch(DEFAULT_SERVER_SETTINGS, {
      threadCachePolicies: { [threadId]: policy },
    });
    expect(backgroundCacheCommandAllowed(settings, projection, command, NOW_MS)).toBe(
      policy === "warm",
    );
  }
  expect(
    isBackgroundCacheCommand({
      ...command,
      commandId: CommandId.make("manual:compact"),
      creationSource: "web",
    }),
  ).toBe(false);
});

it("applies the selected provider delay and context cutoff to machine compaction", () => {
  for (const [driver, idleMinutes] of [
    ["claudeAgent", 55],
    ["codex", 115],
    ["antigravity", 55],
  ] as const) {
    const settings = applyServerSettingsPatch(DEFAULT_SERVER_SETTINGS, {
      machineIdlePolicy: { mode: "compact", [driver]: { minContextTokens: 150_000 } },
    });
    const fixture = (usedTokens: number) => {
      const projection = records({
        usedTokens,
        ...(driver === "claudeAgent" ? { cacheExpiresInMs: 60 * MINUTE_MS } : {}),
      });
      projection.providerThreads = [
        { ...projection.providerThreads[0]!, driver: ProviderDriverKind.make(driver) },
      ];
      return projection;
    };
    const due = NOW_MS + idleMinutes * MINUTE_MS;
    const allowed = (usedTokens: number, now: number) =>
      backgroundCacheCommandAllowed(settings, fixture(usedTokens), compactCommand(), now);
    expect(allowed(150_000, due - 1)).toBe(false);
    expect(allowed(149_999, due)).toBe(false);
    expect(allowed(150_000, due)).toBe(true);
    expect(allowed(150_000, due + 5 * MINUTE_MS)).toBe(false);
  }
});

it("uses Orchestrator limits without changing direct Antigravity compaction", () => {
  const allowed = (
    model: string,
    patch: ServerSettingsPatch,
    after: number,
    usedTokens = 250_000,
  ) => {
    const base = records({ usedTokens });
    base.providerThreads = [
      { ...base.providerThreads[0]!, driver: ProviderDriverKind.make("antigravity") },
    ];
    const selected = { ...modelSelection, model };
    const projection = {
      ...base,
      thread: { ...base.thread, modelSelection: selected },
      runs: [{ ...base.runs[0]!, modelSelection: selected }],
    };
    const settings = applyServerSettingsPatch(DEFAULT_SERVER_SETTINGS, patch);
    return backgroundCacheCommandAllowed(
      settings,
      projection,
      compactCommand(),
      NOW_MS + after * MINUTE_MS,
    );
  };
  const orchestrator = "gemini-pro-orchestrator-neon";
  const direct = "gemini-4-neon";
  const inherited = {
    machineIdlePolicy: {
      mode: "compact",
      antigravity: { idleMinutes: 49, minContextTokens: 230_000 },
    },
  } as const;
  const custom = {
    machineIdlePolicy: {
      ...inherited.machineIdlePolicy,
      antigravityOrchestrator: { idleMinutes: 45, minContextTokens: 300_000 },
    },
  } as const;
  const earlier = {
    machineIdlePolicy: {
      ...custom.machineIdlePolicy,
      antigravityOrchestrator: { idleMinutes: 45 },
    },
  } as const;
  expect(allowed(orchestrator, inherited, 48, 230_000)).toBe(false);
  expect(allowed(orchestrator, inherited, 49, 229_999)).toBe(false);
  expect(allowed(orchestrator, inherited, 49, 230_000)).toBe(true);
  expect(allowed(orchestrator, custom, 45)).toBe(false);
  expect(allowed(orchestrator, custom, 45, 300_000)).toBe(true);
  expect(allowed(orchestrator, earlier, 45)).toBe(true);
  expect(allowed(direct, custom, 49)).toBe(true);
  expect(
    allowed(
      orchestrator,
      { machineIdlePolicy: { mode: "compact", antigravityOrchestrator: "off" } },
      55,
    ),
  ).toBe(false);
});

it("compacts before a known cache expiry when the idle time would outlast it", () => {
  const settings = applyServerSettingsPatch(DEFAULT_SERVER_SETTINGS, {
    machineIdlePolicy: { mode: "compact", claudeAgent: { idleMinutes: 90 } },
  });
  for (const cacheMinutes of [60, 5]) {
    const projection = records({ cacheExpiresInMs: cacheMinutes * MINUTE_MS });
    const due = NOW_MS + (cacheMinutes - 2) * MINUTE_MS;
    const allowed = (now: number) =>
      backgroundCacheCommandAllowed(settings, projection, compactCommand(), now);
    expect(allowed(due - 1)).toBe(false);
    expect(allowed(due)).toBe(true);
    expect(allowed(due + 2 * MINUTE_MS)).toBe(false);
  }
});

it("accepts the compaction right after a scheduled run unless a machine policy or Never says otherwise", () => {
  const user = records({ cacheExpiresInMs: 60 * MINUTE_MS });
  const scheduled = {
    ...user,
    messages: [{ ...user.messages[0]!, scheduledTaskId: ScheduledTaskId.make("task-1") }],
  };
  const allowed = (projection: IdleCompactionRecords, patch: ServerSettingsPatch) =>
    backgroundCacheCommandAllowed(
      applyServerSettingsPatch(DEFAULT_SERVER_SETTINGS, patch),
      projection,
      compactCommand(),
      NOW_MS,
    );
  expect(allowed(scheduled, { idleCompaction: "onReturn" })).toBe(true);
  expect(allowed(scheduled, { idleCompaction: "beforeCacheExpires" })).toBe(true);
  expect(allowed(scheduled, { idleCompaction: "off" })).toBe(false);
  expect(allowed(scheduled, { machineIdlePolicy: { mode: "compact" } })).toBe(false);
  expect(allowed(user, { idleCompaction: "onReturn" })).toBe(false);
  expect(allowed(user, { idleCompaction: "beforeCacheExpires" })).toBe(false);
});

it("compacts on the machine timer whoever started the last turn, while warming needs a user turn", () => {
  const due = NOW_MS + 55 * MINUTE_MS;
  const settings = (mode: "compact" | "warm") =>
    applyServerSettingsPatch(DEFAULT_SERVER_SETTINGS, { machineIdlePolicy: { mode } });
  const warm = {
    ...compactCommand(),
    commandId: CommandId.make(`command:cache-warm:machine:${threadId}:${runId}:${due}`),
  };
  const user = records({ cacheExpiresInMs: 60 * MINUTE_MS });
  for (const [sender, warms] of [
    [{}, true],
    [{ createdBy: "agent", creationSource: "server" }, false],
    [{ createdBy: "agent", creationSource: "provider" }, false],
    [{ scheduledTaskId: ScheduledTaskId.make("task-1") }, false],
  ] as const) {
    const projection = { ...user, messages: [{ ...user.messages[0]!, ...sender }] };
    const allowed = (mode: "compact" | "warm", now: number) =>
      backgroundCacheCommandAllowed(
        settings(mode),
        projection,
        mode === "compact" ? compactCommand() : warm,
        now,
      );
    expect(allowed("compact", due - 1)).toBe(false);
    expect(allowed("compact", due)).toBe(true);
    expect(allowed("warm", due)).toBe(warms);
  }
  // One idle spell compacts at most once, whoever asked for the compaction.
  for (const createdBy of ["user", "agent"] as const) {
    const compacted = {
      ...user,
      messages: [{ ...user.messages[0]!, createdBy, text: "/compact" }],
    };
    expect(
      backgroundCacheCommandAllowed(settings("compact"), compacted, compactCommand(), due),
    ).toBe(false);
  }
  // With an attachment the same text is an ordinary prompt.
  const prompt = {
    ...user,
    messages: [{ ...user.messages[0]!, text: "/compact", attachments: [{} as never] }],
  };
  expect(backgroundCacheCommandAllowed(settings("compact"), prompt, compactCommand(), due)).toBe(
    true,
  );
});

const scheduledTaskId = ScheduledTaskId.make("task-1");
const scheduledSlot = (next: number | null, patch: Partial<ScheduledTask> = {}) =>
  ({
    id: scheduledTaskId,
    enabled: true,
    threadId,
    threadMode: "continue",
    nextRunAt: next === null ? null : DateTime.formatIso(at(next * MINUTE_MS)),
    ...patch,
  }) as ScheduledTask;

function checkMachineIdleTimer(scenario: {
  readonly driver: "claudeAgent" | "antigravity" | "codex";
  readonly idle: number;
  readonly tasks: ReadonlyArray<ScheduledTask>;
  readonly scheduledOrigin?: boolean;
  readonly afterDeferral?: ReadonlyArray<ScheduledTask>;
  readonly changeAfterMs?: number;
  readonly newIdle?: number;
  readonly restartAfterDeferral?: boolean;
  readonly beforeAcceptance?: {
    readonly delayMs: number;
    readonly tasks?: ReadonlyArray<ScheduledTask>;
  };
  readonly compactAt: number | null;
}) {
  return Effect.gen(function* () {
    yield* TestClock.setTime(NOW_MS);
    const data = records(
      scenario.driver === "claudeAgent" ? { cacheExpiresInMs: 59 * MINUTE_MS } : {},
    );
    data.providerThreads = [
      { ...data.providerThreads[0]!, driver: ProviderDriverKind.make(scenario.driver) },
    ];
    const run = data.runs[0]!;
    const armed = yield* Deferred.make<void>();
    const listed = yield* Deferred.make<void>();
    let finished = yield* Deferred.make<void>();
    const initialRefresh = yield* Deferred.make<void>();
    const refreshedAgain = yield* Deferred.make<void>();
    const submitted = yield* Deferred.make<void>();
    const accept = yield* Deferred.make<void>();
    const dispatchedAt: Array<number> = [];
    let refreshes = 0;
    const tracer = Tracer.make({
      span(options) {
        const span = new Tracer.NativeSpan(options);
        const end = span.end.bind(span);
        span.end = (...args) => {
          end(...args);
          if (span.name === "IdleCompactionService.compactWhenDue")
            Deferred.doneUnsafe(finished, Effect.void);
          if (span.name === "ThreadCachePolicyService.refresh") {
            Deferred.doneUnsafe(refreshes++ === 0 ? initialRefresh : refreshedAgain, Effect.void);
          }
        };
        return span;
      },
    });
    const settings = {
      machineIdlePolicy: {
        ...machineIdlePolicy(DEFAULT_SERVER_SETTINGS),
        mode: "compact" as const,
        [scenario.driver]: {
          ...machineIdlePolicy(DEFAULT_SERVER_SETTINGS)[scenario.driver],
          idleMinutes: scenario.idle,
        },
      },
    };
    const runtime = ProviderReplayHarness.layerWithRegistry(
      { name: "machine-idle-compaction" },
      ProviderAdapterRegistry.layerFromAdapters([]),
      { databaseLayer: SqlitePersistence.layerMemory, runEffectWorker: false, settings },
    );
    const layerProjectionStore = Layer.effect(
      ProjectionStore.ProjectionStoreV2,
      Effect.gen(function* () {
        const store = yield* ProjectionStore.ProjectionStoreV2;
        return ProjectionStore.ProjectionStoreV2.of({
          ...store,
          getThreadRecords: (id, fields, filter) =>
            store
              .getThreadRecords(id, fields, filter)
              .pipe(Effect.tap(() => Deferred.succeed(armed, undefined))),
        });
      }),
    ).pipe(Layer.provide(runtime));
    const layerSettings = ServerSettings.layerTest(settings);
    let reactorCursor: number;
    const layerOrchestrator = Layer.effect(
      Orchestrator.OrchestratorV2,
      Effect.gen(function* () {
        const orchestrator = yield* Orchestrator.OrchestratorV2;
        const settingsService = yield* ServerSettings.ServerSettingsService;
        return Orchestrator.OrchestratorV2.of({
          ...orchestrator,
          // Anchor each subscription before startup so the first completion cannot slip past it.
          streamReactorEvents: (reactor) =>
            orchestrator.streamReactorEvents(reactor, reactorCursor),
          dispatch: (command) =>
            Effect.gen(function* () {
              if (scenario.beforeAcceptance !== undefined && command.type === "message.dispatch") {
                yield* Deferred.succeed(submitted, undefined);
                yield* Deferred.await(accept);
                yield* checkBackgroundCachePolicy(command, data).pipe(
                  Effect.provideService(ServerSettings.ServerSettingsService, settingsService),
                  Effect.mapError(
                    (cause) =>
                      new Orchestrator.OrchestratorDispatchError({
                        commandId: command.commandId,
                        commandType: command.type,
                        cause,
                      }),
                  ),
                );
              }
              dispatchedAt.push(DateTime.toEpochMillis(yield* DateTime.now) - NOW_MS);
              return { sequence: 1, storedEvents: [] };
            }),
        });
      }),
    ).pipe(Layer.provide(Layer.mergeAll(runtime, layerSettings)));
    const unsupported = () => Effect.die("Unexpected ScheduledTaskService call");
    let tasks = scenario.tasks;
    const layerScheduledTasks = Layer.succeed(
      ScheduledTaskService.ScheduledTaskService,
      ScheduledTaskService.ScheduledTaskService.of({
        list: () =>
          Effect.sync(() => ({ tasks })).pipe(
            Effect.tap(() => Deferred.succeed(listed, undefined)),
          ),
        find: (id) => Effect.sync(() => tasks.find((task) => task.id === id) ?? null),
        findSettled: (id) => Effect.sync(() => tasks.find((task) => task.id === id) ?? null),
        subscribeList: () => Stream.empty,
        upsert: unsupported,
        setEnabled: unsupported,
        delete: unsupported,
        deleteForThread: unsupported,
        moveThreadTasks: unsupported,
        runNow: unsupported,
        rotateWebhookToken: unsupported,
        listWebhookDeliveries: unsupported,
        getWebhookDelivery: unsupported,
        triggerWebhook: unsupported,
      }),
    );
    yield* Effect.gen(function* () {
      const sink = yield* EventSink.EventSinkV2;
      const base = { threadId, occurredAt: at() };
      yield* sink.write({
        events: [
          { ...base, id: EventId.make("thread"), type: "thread.created", payload: data.thread },
          {
            ...base,
            id: EventId.make("provider-thread"),
            type: "provider-thread.updated",
            payload: data.providerThreads[0]!,
          },
          {
            ...base,
            id: EventId.make("message"),
            type: "message.updated",
            payload: {
              ...data.messages[0]!,
              ...(scenario.scheduledOrigin ? { scheduledTaskId } : {}),
            },
          },
          // Still running, so only its completion below can arm the timer.
          {
            ...base,
            id: EventId.make("run"),
            type: "run.created",
            runId,
            payload: { ...run, status: "running", completedAt: null },
          },
          {
            ...base,
            id: EventId.make("provider-turn"),
            type: "provider-turn.updated",
            payload: data.providerTurns[0]!,
          },
        ],
      });
      const firstScope = yield* Scope.fork(yield* Effect.scope);
      const start = Effect.gen(function* () {
        reactorCursor = yield* sink.latestSequence();
        const service = yield* IdleCompactionService.make;
        yield* service.start();
      });
      yield* start.pipe(Scope.provide(firstScope));
      yield* Deferred.await(initialRefresh);
      yield* sink.write({
        events: [
          { ...base, id: EventId.make("completed"), type: "run.updated", runId, payload: run },
        ],
      });
      yield* Deferred.await(armed);
      yield* TestClock.adjust(scenario.idle * MINUTE_MS - 1);
      expect(dispatchedAt).toEqual([]);
      yield* TestClock.adjust(1);
      if (scenario.afterDeferral !== undefined) {
        expect(dispatchedAt).toEqual([]);
        yield* Deferred.await(listed);
        if (scenario.newIdle !== undefined) {
          // Let the first deferral park, then make the actual settings watcher replace its timer.
          yield* TestClock.adjust(1);
          const service = yield* ServerSettings.ServerSettingsService;
          yield* service.updateSettings({
            machineIdlePolicy: { [scenario.driver]: { idleMinutes: scenario.newIdle } },
          });
          yield* Deferred.await(refreshedAgain);
        }
        if (scenario.restartAfterDeferral) yield* Scope.close(firstScope, Exit.void);
        if (scenario.changeAfterMs !== undefined) yield* TestClock.adjust(scenario.changeAfterMs);
        tasks = scenario.afterDeferral;
        if (scenario.restartAfterDeferral) {
          finished = yield* Deferred.make<void>();
          yield* start;
          yield* Deferred.await(finished);
        }
      }
      if (scenario.beforeAcceptance !== undefined) {
        if (scenario.afterDeferral !== undefined) yield* TestClock.adjust(30_000);
        yield* Deferred.await(submitted);
        yield* TestClock.adjust(scenario.beforeAcceptance.delayMs);
        tasks = scenario.beforeAcceptance.tasks ?? tasks;
        yield* Deferred.succeed(accept, undefined);
      }
      if (scenario.compactAt !== scenario.idle * MINUTE_MS) yield* TestClock.adjust(6 * MINUTE_MS);
      yield* Deferred.await(finished);
      expect(dispatchedAt).toEqual(scenario.compactAt === null ? [] : [scenario.compactAt]);
    }).pipe(
      Effect.provide(
        Layer.mergeAll(
          runtime,
          layerSettings,
          layerScheduledTasks,
          layerProjectionStore,
          layerOrchestrator,
        ),
      ),
      Effect.withTracer(tracer),
      Effect.scoped,
    );
  });
}

it.effect.each([
  { driver: "claudeAgent", idle: 55, warm: 58, control: [scheduledSlot(60)] },
  { driver: "antigravity", idle: 50, warm: 56, control: [scheduledSlot(61)] },
  { driver: "codex", idle: 115, warm: 120, control: [scheduledSlot(null)] },
  {
    driver: "antigravity",
    idle: 50,
    warm: 56,
    control: [scheduledSlot(56, { threadMode: "fresh_session" })],
  },
  { driver: "antigravity", idle: 50, warm: 56, control: [scheduledSlot(56, { enabled: false })] },
  {
    driver: "antigravity",
    idle: 50,
    warm: 56,
    control: [scheduledSlot(56, { threadId: ThreadId.make("other-thread") })],
  },
  { driver: "antigravity", idle: 50, warm: 56, control: [] },
] as const)("defers for a warm $driver continuation but not for $control", (scenario) =>
  Effect.gen(function* () {
    const scheduledOrigin = scenario.driver === "claudeAgent";
    yield* checkMachineIdleTimer({
      ...scenario,
      scheduledOrigin,
      tasks: scenario.control,
      compactAt: scenario.idle * MINUTE_MS,
    });
    yield* checkMachineIdleTimer({
      ...scenario,
      scheduledOrigin,
      tasks: [scheduledSlot(scenario.warm)],
      compactAt: null,
    });
  }),
);

it.effect.each([
  { change: "is paused", changeAfterMs: 0, afterDeferral: [scheduledSlot(51, { enabled: false })] },
  { change: "skips its slot", changeAfterMs: MINUTE_MS + 1, afterDeferral: [scheduledSlot(61)] },
])(
  "compacts within the same idle window when the scheduled task $change",
  ({ changeAfterMs, afterDeferral }) =>
    checkMachineIdleTimer({
      driver: "antigravity",
      idle: 50,
      tasks: [scheduledSlot(51)],
      afterDeferral,
      changeAfterMs,
      compactAt: 50 * MINUTE_MS + (changeAfterMs > 0 ? MINUTE_MS : 0) + 30_000,
    }),
);

it.effect("never resumes a deferred compaction after estimated expiry", () =>
  checkMachineIdleTimer({
    driver: "antigravity",
    idle: 58,
    tasks: [scheduledSlot(59)],
    afterDeferral: [],
    changeAfterMs: 2 * MINUTE_MS,
    compactAt: null,
  }),
);

it.effect.each([
  { restartMinute: 59, compactAt: 59 * MINUTE_MS + 1 },
  { restartMinute: 61, compactAt: null },
])(
  "recovers idle compaction after restart at minute $restartMinute only with a warm cache",
  ({ restartMinute, compactAt }) =>
    checkMachineIdleTimer({
      driver: "antigravity",
      idle: 58,
      tasks: [scheduledSlot(59)],
      afterDeferral: [scheduledSlot(90)],
      changeAfterMs: (restartMinute - 58) * MINUTE_MS + 1,
      restartAfterDeferral: true,
      compactAt,
    }),
);

it.effect("a settings refresh cannot rearm a deferred run past its original deadline", () =>
  checkMachineIdleTimer({
    driver: "antigravity",
    idle: 58,
    tasks: [scheduledSlot(59)],
    newIdle: 61,
    afterDeferral: [scheduledSlot(90)],
    changeAfterMs: MINUTE_MS + 1,
    compactAt: null,
  }),
);

it.effect("rechecks the original cache deadline when a deferred command reaches acceptance", () =>
  checkMachineIdleTimer({
    driver: "antigravity",
    idle: 58,
    tasks: [scheduledSlot(59)],
    afterDeferral: [],
    changeAfterMs: MINUTE_MS + 1,
    beforeAcceptance: { delayMs: MINUTE_MS },
    compactAt: null,
  }),
);

it.effect("rechecks a newly enabled continuation at acceptance", () =>
  Effect.gen(function* () {
    const control = {
      driver: "antigravity",
      idle: 58,
      tasks: [scheduledSlot(59, { enabled: false })],
    } as const;
    yield* checkMachineIdleTimer({
      ...control,
      beforeAcceptance: { delayMs: 30_000 },
      compactAt: 58 * MINUTE_MS + 30_000,
    });
    yield* checkMachineIdleTimer({
      ...control,
      beforeAcceptance: { delayMs: 30_000, tasks: [scheduledSlot(59)] },
      compactAt: null,
    });
  }),
);

function compactionAcceptanceFixture(
  lookup: Effect.Effect<ReadonlyArray<ScheduledTask>, ScheduledTaskError>,
  failSettingsRefresh = () => false,
) {
  return Effect.gen(function* () {
    yield* TestClock.setTime(NOW_MS + 59 * MINUTE_MS);
    const settings = yield* ServerSettings.ServerSettingsService;
    const data = records();
    const selected = { ...modelSelection, model: "gemini-pro-orchestrator-neon" };
    data.thread = { ...data.thread, modelSelection: selected };
    data.runs = [{ ...data.runs[0]!, modelSelection: selected }];
    data.providerThreads = [
      { ...data.providerThreads[0]!, driver: ProviderDriverKind.make("antigravity") },
    ];
    let accepting = false;
    let lookedUp = false;
    const submissions: Array<CommandId> = [];
    const accepted: Array<CommandId> = [];
    const refreshed: Array<Settings> = [];
    const settingsAtAcceptance = {
      ...settings,
      getSettings: Effect.suspend(() => {
        if (!lookedUp) return settings.getSettings;
        if (failSettingsRefresh()) {
          return Effect.fail(
            new ServerSettingsError({ settingsPath: "<memory>", operation: "read-file" }),
          );
        }
        return settings.getSettings.pipe(
          Effect.tap((current) =>
            Effect.sync(() => {
              refreshed.push(current);
            }),
          ),
        );
      }),
    };
    const dispatcher = makeIdleCompactionDispatch(
      {
        dispatch: (command) =>
          Effect.gen(function* () {
            if (command.type !== "message.dispatch")
              return yield* Effect.die("Expected compaction");
            submissions.push(command.commandId);
            accepting = true;
            lookedUp = false;
            yield* checkBackgroundCachePolicy(command, data).pipe(
              Effect.provideService(ServerSettings.ServerSettingsService, settingsAtAcceptance),
              Effect.ensuring(
                Effect.sync(() => {
                  accepting = false;
                }),
              ),
              Effect.mapError(
                (cause) =>
                  new Orchestrator.OrchestratorDispatchError({
                    commandId: command.commandId,
                    commandType: command.type,
                    cause,
                  }),
              ),
            );
            accepted.push(command.commandId);
            return { sequence: 1, storedEvents: [] };
          }),
      },
      {
        list: () =>
          Effect.suspend(() =>
            accepting
              ? lookup.pipe(
                  Effect.map((tasks) => {
                    lookedUp = true;
                    return { tasks };
                  }),
                )
              : Effect.succeed({ tasks: [] }),
          ),
      },
      at(),
    );
    const send = Effect.gen(function* () {
      const current = yield* settings.getSettings;
      const nowMs = DateTime.toEpochMillis(yield* DateTime.now);
      const window = dispatcher.window(data, nowMs, current.machineIdlePolicy);
      return window === null
        ? "closed"
        : yield* dispatcher.send(threadId, current.machineIdlePolicy, window);
    });
    return { settings, send, submissions, accepted, refreshed };
  }).pipe(
    Effect.provide(
      ServerSettings.layerTest({
        machineIdlePolicy: {
          ...machineIdlePolicy(DEFAULT_SERVER_SETTINGS),
          mode: "compact",
          antigravity: {
            ...machineIdlePolicy(DEFAULT_SERVER_SETTINGS).antigravity,
            idleMinutes: 58,
          },
        },
      }),
    ),
  );
}

it.effect.each([
  { threadCachePolicies: { [threadId]: "off" } },
  { machineIdlePolicy: { mode: "off" } },
  { machineIdlePolicy: { antigravityOrchestrator: "off" } },
  { machineIdlePolicy: { antigravityOrchestrator: { idleMinutes: 61 } } },
] as const)("honors %j selected while acceptance awaits scheduled tasks", (patch) =>
  Effect.gen(function* () {
    const entered = yield* Deferred.make<void>();
    const release = yield* Deferred.make<void>();
    const { send, settings, accepted, refreshed } = yield* compactionAcceptanceFixture(
      Deferred.succeed(entered, undefined).pipe(
        Effect.andThen(Deferred.await(release)),
        Effect.as([]),
      ),
    );
    const checking = yield* Effect.forkChild(send);
    yield* Deferred.await(entered);
    const updated = yield* settings.updateSettings(patch);
    yield* Deferred.succeed(release, undefined);
    yield* TestClock.adjust("30 seconds");
    expect(yield* Fiber.join(checking)).toBe("retry");
    expect(refreshed).toEqual([updated]);
    expect(accepted).toEqual([]);
  }),
);

it.effect.each([
  { phase: "scheduled-task lookup", persistent: false },
  { phase: "scheduled-task lookup", persistent: true },
  { phase: "settings re-read", persistent: false },
  { phase: "settings re-read", persistent: true },
])(
  "retries a $phase failure without consuming the command or extending expiry (persistent: $persistent)",
  ({ phase, persistent }) =>
    Effect.gen(function* () {
      let attempts = 0;
      const shouldFail = () => ++attempts === 1 || persistent;
      const { send, accepted, submissions } = yield* compactionAcceptanceFixture(
        Effect.suspend(() =>
          phase === "scheduled-task lookup" && shouldFail()
            ? Effect.fail(new ScheduledTaskError({ message: "Lookup unavailable" }))
            : Effect.succeed([]),
        ),
        () => phase === "settings re-read" && shouldFail(),
      );
      const attempt = yield* Effect.forkChild(send);
      yield* TestClock.adjust("30 seconds");
      expect(yield* Fiber.join(attempt)).toBe("retry");
      expect(accepted).toEqual([]);
      const retry = yield* Effect.forkChild(send);
      if (persistent) yield* TestClock.adjust("30 seconds");
      expect(yield* Fiber.join(retry)).toBe("done");
      const { commandId } = compactCommand();
      expect(submissions).toEqual([commandId, commandId]);
      expect(accepted).toEqual(persistent ? [] : [commandId]);
      if (!persistent) yield* TestClock.adjust("30 seconds");
      expect(yield* send).toBe("closed");
    }),
);

it.effect("retains a schedule deferral discovered before a failed settings re-read", () =>
  Effect.gen(function* () {
    let tasks = [scheduledSlot(59.9)];
    let settingsUnavailable = true;
    const { send, accepted, submissions } = yield* compactionAcceptanceFixture(
      Effect.sync(() => tasks),
      () => settingsUnavailable,
    );
    yield* TestClock.adjust("45 seconds");
    const checking = yield* Effect.forkChild(send);
    // The slot and estimated cache expiry both pass before another 30-second retry.
    yield* TestClock.adjust("30 seconds");
    expect(yield* Fiber.join(checking)).toBe("done");
    tasks = [];
    settingsUnavailable = false;
    expect(yield* send).toBe("closed");
    expect(submissions).toEqual([compactCommand().commandId]);
    expect(accepted).toEqual([]);
  }),
);

it("blocks stale machine warm commands and compaction after a synthetic warm turn", () => {
  const settings = applyServerSettingsPatch(DEFAULT_SERVER_SETTINGS, {
    machineIdlePolicy: { mode: "warm" },
  });
  const projection = records({ cacheExpiresInMs: 60 * MINUTE_MS });
  const due = NOW_MS + 55 * MINUTE_MS;
  const command = {
    ...compactCommand(),
    commandId: CommandId.make(`command:cache-warm:machine:${threadId}:${runId}:${due}`),
  };
  expect(backgroundCacheCommandAllowed(settings, projection, command, due - 1)).toBe(false);
  expect(backgroundCacheCommandAllowed(settings, projection, command, due)).toBe(true);
  expect(backgroundCacheCommandAllowed(settings, records(), command, due)).toBe(false);
  const expired = records();
  const latestTurn = expired.providerTurns[0]!;
  expired.providerTurns = [
    {
      ...latestTurn,
      id: ProviderTurnId.make("earlier-cache-write"),
      tokenUsage: {
        ...latestTurn.tokenUsage!,
        updatedAt: DateTime.formatIso(at(-MINUTE_MS)),
        promptCacheTtlMs: 5 * MINUTE_MS,
      },
    },
    { ...latestTurn, ordinal: 2 },
  ];
  expect(backgroundCacheCommandAllowed(settings, expired, command, due)).toBe(false);
  const afterManual = {
    ...projection,
    messages: [{ ...projection.messages[0]!, text: "/compact" }],
  };
  expect(backgroundCacheCommandAllowed(settings, afterManual, command, due)).toBe(false);
  const off = applyServerSettingsPatch(settings, { machineIdlePolicy: { mode: "off" } });
  expect(backgroundCacheCommandAllowed(off, projection, command, due)).toBe(false);
  const threadOff = applyServerSettingsPatch(settings, {
    threadCachePolicies: { [threadId]: "off" },
  });
  expect(backgroundCacheCommandAllowed(threadOff, projection, command, due)).toBe(false);
  const machineCompact = applyServerSettingsPatch(threadOff, {
    machineIdlePolicy: { mode: "compact" },
  });
  expect(backgroundCacheCommandAllowed(machineCompact, projection, compactCommand(), due)).toBe(
    false,
  );
  const warmMessageId = MessageId.make(`message:cache-warm:machine:${threadId}`);
  const afterWarm = {
    ...projection,
    runs: [{ ...projection.runs[0]!, userMessageId: warmMessageId }],
    messages: [{ ...projection.messages[0]!, id: warmMessageId, createdBy: "system" as const }],
  };
  expect(backgroundCacheCommandAllowed(settings, afterWarm, command, due)).toBe(false);
  const compact = applyServerSettingsPatch(settings, { machineIdlePolicy: { mode: "compact" } });
  expect(backgroundCacheCommandAllowed(compact, afterWarm, compactCommand(), due)).toBe(false);
});

it("keeps a pending native run from racing an already eligible machine compaction", () => {
  const settings = applyServerSettingsPatch(DEFAULT_SERVER_SETTINGS, {
    machineIdlePolicy: { mode: "compact" },
  });
  const projection = records({ cacheExpiresInMs: 60 * MINUTE_MS });
  const due = NOW_MS + 55 * MINUTE_MS;
  const older = {
    ...projection.runs[0]!,
    id: RunId.make("older-running"),
    ordinal: 1,
    status: "running" as const,
  };
  expect(backgroundCacheCommandAllowed(settings, projection, compactCommand(), due)).toBe(true);
  expect(
    backgroundCacheCommandAllowed(
      settings,
      { ...projection, runs: [older, { ...projection.runs[0]!, ordinal: 2 }] },
      compactCommand(),
      due,
    ),
  ).toBe(false);
});

it("skips unsupported automatic compaction without suppressing manual compaction errors", () => {
  const driver = ProviderDriverKind.make("antigravity");
  const cause = new ProviderAdapterTurnStartError({
    driver,
    threadId,
    providerThreadId,
    runId,
    cause: new ProviderCompactionUnsupportedError({ driver, providerThreadId }),
  });
  const terminal = {
    type: "turn.terminal",
    driver,
    providerThreadId,
    providerTurnId: ProviderTurnId.make("unsupported-compaction"),
    runOrdinal: 2,
    failureItemOrdinal: 1,
    status: "failed",
    failure: makeProviderFailure({ cause, class: "provider_error" }),
    threadDisposition: "reusable",
  } as const;
  const message = {
    messageId: MessageId.make(`idle-compact:${threadId}:${runId}`),
    text: "/compact",
    attachments: [],
    createdBy: "agent",
    creationSource: "server",
  } as const;
  expect(idleCompactionStartOutcome(message, cause, terminal)).toMatchObject({
    status: "cancelled",
    failure: null,
  });
  expect(idleCompactionStartOutcome(message, new Error("transient"), terminal)).toBe(terminal);
  expect(
    idleCompactionStartOutcome(
      { ...message, createdBy: "user", creationSource: "web" },
      cause,
      terminal,
    ),
  ).toBe(terminal);
});
