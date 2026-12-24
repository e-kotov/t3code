import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import { assert, it } from "@effect/vitest";
import {
  EventId,
  NodeId,
  ProjectId,
  ProviderThreadId,
  ProviderTurnId,
  RunId,
  ThreadId,
  TurnItemId,
} from "@t3tools/contracts/baseSchemas";
import type { ModelSelection } from "@t3tools/contracts/modelSelection";
import {
  type OrchestrationV2CacheHud,
  type OrchestrationV2ProviderTurnTokenUsage,
  OrchestrationV2ShellHttpSnapshot,
  OrchestrationV2ShellStreamItem,
} from "@t3tools/contracts/orchestrationV2";
import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";

import * as SqlitePersistence from "../persistence/Sqlite.ts";
import { cacheHudFromProjection } from "./ProjectionCacheHud.ts";
import * as ProjectionStore from "./ProjectionStore.ts";

const driver = ProviderDriverKind.make("claudeAgent");
const sonnet = {
  instanceId: ProviderInstanceId.make("claudeAgent"),
  model: "claude-sonnet-4-6",
} satisfies ModelSelection;
const opus = { ...sonnet, model: "claude-opus-4-6" } satisfies ModelSelection;
const scopeOf = (selection: ModelSelection) => `${selection.instanceId}:${selection.model}`;
const HOUR_MS = 60 * 60_000;
const FIVE_MINUTES_MS = 5 * 60_000;
// Report time rises with the ordinal: SQL bounds by ordinal, derivation by time.
const reportedAt = (ordinal: number) =>
  DateTime.formatIso(DateTime.makeUnsafe(Date.UTC(2026, 9, 19, 9, 0, 0) + ordinal * 1_000));

const cacheRead = (
  ordinal: number,
  selection: ModelSelection,
): OrchestrationV2ProviderTurnTokenUsage => ({
  usedTokens: 10_000 + ordinal,
  inputTokens: 10_000 + ordinal,
  cachedInputTokens: 9_000,
  cacheCreationTokens: 0,
  cacheScopeKey: scopeOf(selection),
  updatedAt: reportedAt(ordinal),
});
const cacheWrite = (
  ordinal: number,
  selection: ModelSelection,
  promptCacheTtlMs: number,
): OrchestrationV2ProviderTurnTokenUsage => ({
  usedTokens: 10_000 + ordinal,
  inputTokens: 10_000 + ordinal,
  cachedInputTokens: 0,
  cacheCreationTokens: 8_000,
  cacheScopeKey: scopeOf(selection),
  promptCacheTtlMs,
  updatedAt: reportedAt(ordinal),
});

const layerSql = ProjectionStore.layer.pipe(
  Layer.provideMerge(SqlitePersistence.layerMemory),
  Layer.provide(NodeCrypto.layerDigest),
);

it.effect("SQL shells derive the cache HUD from the active provider thread's recent reports", () =>
  Effect.gen(function* () {
    const store = yield* ProjectionStore.ProjectionStoreV2;
    const now = yield* DateTime.now;
    const threadId = ThreadId.make("thread:cache-hud");
    const nodeId = NodeId.make("node:cache-hud");
    let eventCount = 0;
    const nextEventId = () => EventId.make(`event:cache-hud:${++eventCount}`);

    const assertCacheHud = Effect.fnUntraced(function* (expected: OrchestrationV2CacheHud | null) {
      const snapshot = yield* store.getShellSnapshot();
      const listed = snapshot.threads.find((thread) => thread.id === threadId);
      assert.deepEqual((yield* store.getThreadShell(threadId))?.cacheHud, expected);
      assert.deepEqual(listed?.cacheHud, expected);

      const snapshotCodec = Schema.toCodecJson(OrchestrationV2ShellHttpSnapshot);
      const packedSnapshot = yield* Schema.encodeEffect(snapshotCodec)({
        ...snapshot,
        projects: [],
        compactShell: true,
      });
      const decoded = yield* Schema.decodeEffect(snapshotCodec)(packedSnapshot);
      assert.deepEqual(
        decoded.threads.find((thread) => thread.id === threadId)?.cacheHud,
        expected,
      );
      const patchCodec = Schema.toCodecJson(OrchestrationV2ShellStreamItem);
      const packedPatch = yield* Schema.encodeEffect(patchCodec)({
        kind: "thread.patched",
        sequence: 1,
        location: "active",
        threadId,
        patch: { cacheHud: expected },
      });
      const patch = yield* Schema.decodeEffect(patchCodec)(packedPatch);
      assert.equal(patch.kind, "thread.patched");
      assert.deepEqual(
        patch.kind === "thread.patched" ? patch.patch.cacheHud : undefined,
        expected,
      );
    });
    const activateProviderThread = (providerThreadId: ProviderThreadId) =>
      store.apply({
        id: nextEventId(),
        type: "provider-thread.updated",
        threadId,
        occurredAt: now,
        payload: {
          id: providerThreadId,
          driver,
          providerInstanceId: sonnet.instanceId,
          providerSessionId: null,
          appThreadId: threadId,
          ownerNodeId: null,
          nativeThreadRef: null,
          nativeConversationHeadRef: null,
          status: "idle",
          firstRunOrdinal: 1,
          lastRunOrdinal: 1,
          handoffIds: [],
          forkedFrom: null,
          createdAt: now,
          updatedAt: now,
          pendingBackgroundTasks: [],
        },
      });
    const reportUsage = (
      providerThreadId: ProviderThreadId,
      ordinal: number,
      tokenUsage: OrchestrationV2ProviderTurnTokenUsage,
    ) =>
      store.apply({
        id: nextEventId(),
        type: "provider-turn.updated",
        threadId,
        nodeId,
        driver,
        occurredAt: now,
        payload: {
          id: ProviderTurnId.make(`${providerThreadId}:turn:${ordinal}`),
          providerThreadId,
          nodeId,
          runAttemptId: null,
          nativeTurnRef: null,
          ordinal,
          status: "completed",
          startedAt: now,
          completedAt: now,
          tokenUsage,
        },
      });

    yield* store.apply({
      id: nextEventId(),
      type: "thread.created",
      threadId,
      occurredAt: now,
      payload: {
        createdBy: "user",
        creationSource: "web",
        id: threadId,
        projectId: ProjectId.make("project:cache-hud"),
        title: "Cache HUD",
        providerInstanceId: sonnet.instanceId,
        modelSelection: sonnet,
        runtimeMode: "full-access",
        interactionMode: "default",
        branch: null,
        worktreePath: null,
        activeProviderThreadId: null,
        lineage: { parentThreadId: null, relationshipToParent: null, rootThreadId: threadId },
        forkedFrom: null,
        createdAt: now,
        updatedAt: now,
        archivedAt: null,
        settledOverride: null,
        settledAt: null,
        lastVisitedAt: null,
        deletedAt: null,
      },
    });
    yield* assertCacheHud(null);

    // A provider thread without usage has no clock yet.
    const first = ProviderThreadId.make("provider-thread:cache-hud:first");
    yield* activateProviderThread(first);
    yield* assertCacheHud(null);
    const written = cacheWrite(1, sonnet, HOUR_MS);
    yield* reportUsage(first, 1, written);
    yield* assertCacheHud({ driver, usage: written, ttlMs: HOUR_MS, basis: "reported" });

    // A newly active provider thread never shows the previous thread's clock or TTL.
    const second = ProviderThreadId.make("provider-thread:cache-hud:second");
    yield* activateProviderThread(second);
    yield* assertCacheHud(null);
    const read = cacheRead(1, sonnet);
    yield* reportUsage(second, 1, read);
    yield* assertCacheHud({ driver, usage: read, basis: "unknown" });

    // Reports scoped to the previous model stop counting after a model change.
    const thread = (yield* store.getThreadProjection(threadId)).thread;
    yield* store.apply({
      id: nextEventId(),
      type: "thread.model-selection-updated",
      threadId,
      occurredAt: now,
      payload: { ...thread, modelSelection: opus },
    });
    yield* assertCacheHud(null);
    const opusRead = cacheRead(2, opus);
    yield* reportUsage(second, 2, opusRead);
    yield* assertCacheHud({ driver, usage: opusRead, basis: "unknown" });

    // Only the 64 most recent reports count: a TTL survives 63 later reads, not 64.
    yield* reportUsage(second, 3, cacheWrite(3, opus, FIVE_MINUTES_MS));
    for (let ordinal = 4; ordinal <= 66; ordinal++) {
      yield* reportUsage(second, ordinal, cacheRead(ordinal, opus));
    }
    yield* assertCacheHud({
      driver,
      usage: cacheRead(66, opus),
      ttlMs: FIVE_MINUTES_MS,
      basis: "reported",
    });
    yield* reportUsage(second, 67, cacheRead(67, opus));
    yield* assertCacheHud({ driver, usage: cacheRead(67, opus), basis: "unknown" });
  }).pipe(Effect.provide(layerSql)),
);

it.effect(
  "SQL shells fall back to active provider contextUsage when turns have no tokenUsage",
  () =>
    Effect.gen(function* () {
      const store = yield* ProjectionStore.ProjectionStoreV2;
      const now = yield* DateTime.now;
      const threadId = ThreadId.make("thread:antigravity-hud");
      const providerThreadId = ProviderThreadId.make("provider-thread:antigravity-hud");
      const antigravityDriver = ProviderDriverKind.make("antigravity");
      const selection = {
        instanceId: ProviderInstanceId.make("antigravity"),
        model: "gemini-3.8-flash-high",
      } satisfies ModelSelection;

      yield* store.apply({
        id: EventId.make("event:antigravity-1"),
        type: "thread.created",
        threadId,
        occurredAt: now,
        payload: {
          createdBy: "user",
          creationSource: "web",
          id: threadId,
          projectId: ProjectId.make("project:antigravity-hud"),
          title: "Antigravity HUD",
          providerInstanceId: selection.instanceId,
          modelSelection: selection,
          runtimeMode: "full-access",
          interactionMode: "default",
          branch: null,
          worktreePath: null,
          activeProviderThreadId: providerThreadId,
          lineage: { parentThreadId: null, relationshipToParent: null, rootThreadId: threadId },
          forkedFrom: null,
          createdAt: now,
          updatedAt: now,
          archivedAt: null,
          settledOverride: null,
          settledAt: null,
          lastVisitedAt: null,
          deletedAt: null,
        },
      });

      yield* store.apply({
        id: EventId.make("event:antigravity-2"),
        type: "provider-thread.updated",
        threadId,
        occurredAt: now,
        payload: {
          id: providerThreadId,
          driver: antigravityDriver,
          providerInstanceId: selection.instanceId,
          providerSessionId: null,
          appThreadId: threadId,
          ownerNodeId: null,
          nativeThreadRef: null,
          nativeConversationHeadRef: null,
          status: "idle",
          firstRunOrdinal: 1,
          lastRunOrdinal: 1,
          handoffIds: [],
          forkedFrom: null,
          createdAt: now,
          updatedAt: now,
          contextUsage: {
            usedTokens: 132_895,
            maxTokens: 1_048_576,
          },
          pendingBackgroundTasks: [],
        },
      });

      const listed = (yield* store.getShellSnapshot()).threads.find(
        (thread) => thread.id === threadId,
      );
      const shell = yield* store.getThreadShell(threadId);

      const expectedHud: OrchestrationV2CacheHud = {
        driver: antigravityDriver,
        usage: {
          usedTokens: 132_895,
          maxTokens: 1_048_576,
          updatedAt: DateTime.formatIso(now),
        },
        basis: "unknown",
      };

      assert.deepEqual(shell?.cacheHud, expectedHud);
      assert.deepEqual(listed?.cacheHud, expectedHud);
    }).pipe(Effect.provide(layerSql)),
);

it.effect.each([
  { model: "gemini-4-neon", servedModel: "gemini-4-neon-high" },
  { model: "gemini-pro-orchestrator-neon", servedModel: "gemini-pro-orchestrator-neon" },
])(
  "marks shell and projection cache HUD compacted until fresh usage arrives ($model)",
  ({ model, servedModel }) =>
    Effect.gen(function* () {
      const store = yield* ProjectionStore.ProjectionStoreV2;
      const t0 = DateTime.makeUnsafe("2026-12-13T23:39:00.000Z");
      const t1 = DateTime.makeUnsafe("2026-12-14T00:35:00.000Z");
      const t2 = DateTime.makeUnsafe("2026-12-14T08:27:35.000Z");
      const threadId = ThreadId.make("thread:antigravity-compacted-hud");
      const providerThreadId = ProviderThreadId.make("provider-thread:antigravity-compacted-hud");
      const nodeId = NodeId.make("node:antigravity-compacted-hud");
      const antigravityDriver = ProviderDriverKind.make("antigravity");
      const selection = {
        instanceId: ProviderInstanceId.make("antigravity"),
        model,
      } satisfies ModelSelection;

      const assertHud = Effect.fnUntraced(function* (expected: OrchestrationV2CacheHud | null) {
        const listed = (yield* store.getShellSnapshot()).threads.find(
          (thread) => thread.id === threadId,
        );
        assert.deepEqual((yield* store.getThreadShell(threadId))?.cacheHud, expected);
        assert.deepEqual(listed?.cacheHud, expected);
        assert.deepEqual(
          cacheHudFromProjection(yield* store.getThreadProjection(threadId)),
          expected,
        );
      });

      yield* store.apply({
        id: EventId.make("event:ag-compact-1"),
        type: "thread.created",
        threadId,
        occurredAt: t0,
        payload: {
          createdBy: "user",
          creationSource: "web",
          id: threadId,
          projectId: ProjectId.make("project:antigravity-compacted-hud"),
          title: "Antigravity Compacted HUD",
          providerInstanceId: selection.instanceId,
          modelSelection: selection,
          runtimeMode: "full-access",
          interactionMode: "default",
          branch: null,
          worktreePath: null,
          activeProviderThreadId: providerThreadId,
          lineage: { parentThreadId: null, relationshipToParent: null, rootThreadId: threadId },
          forkedFrom: null,
          createdAt: t0,
          updatedAt: t0,
          archivedAt: null,
          settledOverride: null,
          settledAt: null,
          lastVisitedAt: null,
          deletedAt: null,
        },
      });

      yield* store.apply({
        id: EventId.make("event:ag-compact-2"),
        type: "provider-thread.updated",
        threadId,
        occurredAt: t0,
        payload: {
          id: providerThreadId,
          driver: antigravityDriver,
          providerInstanceId: selection.instanceId,
          providerSessionId: null,
          appThreadId: threadId,
          ownerNodeId: null,
          nativeThreadRef: null,
          nativeConversationHeadRef: null,
          status: "idle",
          firstRunOrdinal: 1,
          lastRunOrdinal: 1,
          handoffIds: [],
          forkedFrom: null,
          createdAt: t0,
          updatedAt: t0,
          contextUsage: { usedTokens: 303_482, maxTokens: 1_048_576 },
          pendingBackgroundTasks: [],
        },
      });

      const preCompactionUsage: OrchestrationV2ProviderTurnTokenUsage = {
        usedTokens: 303_482,
        maxTokens: 1_048_576,
        inputTokens: 302_868,
        cachedInputTokens: 296_836,
        cacheCreationTokens: 0,
        cacheScopeKey: scopeOf(selection),
        updatedAt: DateTime.formatIso(t0),
      };
      yield* store.apply({
        id: EventId.make("event:ag-compact-3"),
        type: "provider-turn.updated",
        threadId,
        nodeId,
        driver: antigravityDriver,
        occurredAt: t0,
        payload: {
          id: ProviderTurnId.make(`${providerThreadId}:turn:1`),
          providerThreadId,
          nodeId,
          runAttemptId: null,
          nativeTurnRef: null,
          ordinal: 1,
          status: "completed",
          startedAt: t0,
          completedAt: t0,
          tokenUsage: preCompactionUsage,
          model: servedModel,
        },
      });
      yield* assertHud({
        driver: antigravityDriver,
        usage: preCompactionUsage,
        ttlMs: 60 * 60_000,
        basis: "estimated",
      });

      // Completed compaction without post-compaction usage outdates the pre-compaction HUD.
      yield* store.apply({
        id: EventId.make("event:ag-compact-4"),
        type: "turn-item.updated",
        threadId,
        runId: RunId.make("run:ag-compact:2"),
        nodeId,
        driver: antigravityDriver,
        occurredAt: t1,
        payload: {
          id: TurnItemId.make("item:ag-compact:2"),
          threadId,
          runId: RunId.make("run:ag-compact:2"),
          nodeId,
          providerThreadId,
          providerTurnId: ProviderTurnId.make(`${providerThreadId}:turn:2`),
          nativeItemRef: null,
          parentItemId: null,
          ordinal: 2,
          type: "compaction",
          driver: antigravityDriver,
          status: "completed",
          title: "Context compacted",
          startedAt: t1,
          completedAt: t1,
          updatedAt: t1,
        },
      });
      yield* store.apply({
        id: EventId.make("event:ag-compact-5"),
        type: "provider-thread.updated",
        threadId,
        occurredAt: t1,
        payload: {
          id: providerThreadId,
          driver: antigravityDriver,
          providerInstanceId: selection.instanceId,
          providerSessionId: null,
          appThreadId: threadId,
          ownerNodeId: null,
          nativeThreadRef: null,
          nativeConversationHeadRef: null,
          status: "idle",
          firstRunOrdinal: 1,
          lastRunOrdinal: 2,
          handoffIds: [],
          forkedFrom: null,
          createdAt: t0,
          updatedAt: t1,
          contextUsage: null,
          pendingBackgroundTasks: [],
        },
      });
      yield* assertHud({
        driver: antigravityDriver,
        usage: { usedTokens: 303_482, maxTokens: 1_048_576, updatedAt: DateTime.formatIso(t0) },
        basis: "unknown",
        compactedAt: DateTime.formatIso(t1),
      });

      // The next turn's live context update replaces the compacted HUD with post-compaction size only.
      yield* store.apply({
        id: EventId.make("event:ag-compact-6"),
        type: "provider-turn.updated",
        threadId,
        nodeId,
        driver: antigravityDriver,
        occurredAt: t2,
        payload: {
          id: ProviderTurnId.make(`${providerThreadId}:turn:3`),
          providerThreadId,
          nodeId,
          runAttemptId: null,
          nativeTurnRef: null,
          ordinal: 3,
          status: "running",
          startedAt: t2,
          completedAt: null,
          tokenUsage: {
            usedTokens: 43_650,
            maxTokens: 1_048_576,
            inputTokens: 0,
            cacheScopeKey: scopeOf(selection),
            updatedAt: DateTime.formatIso(t2),
          },
        },
      });
      yield* assertHud({
        driver: antigravityDriver,
        usage: {
          usedTokens: 43_650,
          maxTokens: 1_048_576,
          updatedAt: DateTime.formatIso(t2),
        },
        basis: "unknown",
      });
    }).pipe(Effect.provide(layerSql)),
);
