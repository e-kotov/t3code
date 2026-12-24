import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, it } from "@effect/vitest";
import { ProviderThreadId, ProviderTurnId } from "@t3tools/contracts/baseSchemas";
import type {
  OrchestrationV2ProviderThread,
  OrchestrationV2ProviderTurn,
  OrchestrationV2TurnItem,
} from "@t3tools/contracts/orchestrationV2";
import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import type { ServerSettings } from "@t3tools/contracts/settings";
import type * as ProviderAdapter from "@t3tools/provider-core/server/ProviderAdapter";
import type * as ProviderHost from "@t3tools/provider-core/server/ProviderHost";
import { deriveCacheHud } from "@t3tools/shared/cacheHud";
import * as NodeSqliteClient from "@t3tools/shared/nodeSqliteClient";
import * as Digest from "effect/crypto/Digest";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import * as Queue from "effect/Queue";
import * as Ref from "effect/Ref";
import * as Stream from "effect/Stream";
import * as SqlClient from "effect/sql/SqlClient";

import { resolveAntigravityInstanceDirectories } from "../../provider/antigravityAuthSupport.ts";
import { withAntigravityTurnUsage } from "./AntigravityTurnUsage.ts";

function protoNumber(field: number, value: number): number[] {
  const varint = (number: number) => {
    const bytes: number[] = [];
    do {
      const byte = number % 128;
      number = Math.floor(number / 128);
      bytes.push(byte + (number > 0 ? 128 : 0));
    } while (number > 0);
    return bytes;
  };
  return [...varint(field * 8), ...varint(value)];
}

function protoBytes(field: number, bytes: readonly number[]): number[] {
  const encoded = protoNumber(field, bytes.length);
  encoded[0] = encoded[0]! + 2;
  return [...encoded, ...bytes];
}

function generation(usage: {
  readonly uncached: number;
  readonly output: number;
  readonly creation: number;
  readonly cached: number;
}) {
  return new Uint8Array(
    protoBytes(1, [
      ...protoBytes(4, [
        ...protoNumber(2, usage.uncached),
        ...protoNumber(3, usage.output),
        ...protoNumber(4, usage.creation),
        ...protoNumber(5, usage.cached),
      ]),
    ]),
  );
}

const insertGeneration = (filename: string, data: Uint8Array, idx?: number) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql.unsafe(
      "CREATE TABLE IF NOT EXISTS gen_metadata (idx INTEGER PRIMARY KEY, data BLOB)",
    );
    if (idx !== undefined) {
      yield* sql.unsafe("INSERT INTO gen_metadata (idx, data) VALUES (?, ?)", [idx, data]);
    } else {
      yield* sql.unsafe(
        "INSERT INTO gen_metadata (idx, data) VALUES (COALESCE((SELECT MAX(idx) + 1 FROM gen_metadata), 0), ?)",
        [data],
      );
    }
  }).pipe(Effect.provide(NodeSqliteClient.layer({ filename })));

const instanceId = ProviderInstanceId.make("antigravity");
const sessionId = "3f2b8c1e-4d5a-4b6c-8e7f-9a0b1c2d3e4f";
const providerThreadId = ProviderThreadId.make("provider-thread:antigravity-usage");
const modelSelection = { instanceId, model: "gemini-3.1-pro-high" };
const contextUsage = { usedTokens: 120_000, maxTokens: 1_048_576 };

const providerThread = {
  id: providerThreadId,
  nativeThreadRef: { nativeId: sessionId },
  contextUsage: null,
} as unknown as OrchestrationV2ProviderThread;

const driver = ProviderDriverKind.make("antigravity");

const turnEvent = (
  id: string,
  status: OrchestrationV2ProviderTurn["status"],
  completedAt: DateTime.Utc | null = null,
): ProviderAdapter.ProviderAdapterEvent => ({
  type: "provider_turn.updated",
  driver,
  providerTurn: {
    id: ProviderTurnId.make(id),
    providerThreadId,
    status,
    completedAt,
  } as OrchestrationV2ProviderTurn,
});

const threadEvent = (
  usage: { readonly usedTokens: number; readonly maxTokens: number } | null,
  updatedAt: string,
): ProviderAdapter.ProviderAdapterEvent => ({
  type: "provider_thread.updated",
  driver,
  providerThread: {
    ...providerThread,
    contextUsage: usage,
    updatedAt: DateTime.makeUnsafe(updatedAt),
  },
});

const compactionEvent = (
  status: "running" | "completed" | "failed",
  updatedAt: string,
): ProviderAdapter.ProviderAdapterEvent => ({
  type: "turn_item.updated",
  driver,
  turnItem: {
    providerThreadId,
    type: "compaction",
    driver,
    status,
    completedAt: status === "completed" ? DateTime.makeUnsafe(updatedAt) : null,
    updatedAt: DateTime.makeUnsafe(updatedAt),
  } as unknown as OrchestrationV2TurnItem,
});

const tokenUsageOf = (event: ProviderAdapter.ProviderAdapterEvent | undefined) =>
  event?.type === "provider_turn.updated" ? event.providerTurn.tokenUsage : undefined;

const finalRequest = generation({ uncached: 2_000, output: 300, creation: 500, cached: 117_500 });
const finalRequestUsage = (updatedAt: string) => ({
  cacheScopeKey: "antigravity:gemini-3.1-pro-high",
  usedTokens: 120_000,
  maxTokens: 1_048_576,
  inputTokens: 120_000,
  cachedInputTokens: 117_500,
  cacheCreationTokens: 500,
  outputTokens: 300,
  reasoningOutputTokens: 0,
  updatedAt,
});

const setup = Effect.fn("test.antigravityTurnUsage")(function* (
  initialAccess: "allowed" | "denied" | undefined,
  subscriptionEvents?: ReadonlyArray<ProviderAdapter.ProviderAdapterEvent>,
) {
  const fileSystem = yield* FileSystem.FileSystem;
  const databaseChecks = yield* Ref.make(0);
  const snapshot = (usageAccess: "allowed" | "denied" | undefined) =>
    ({
      providerInstances: {
        [instanceId]: { driver, enabled: true, usageAccess },
        unrelated: { driver, enabled: true, usageAccess: "allowed" },
      },
    }) as unknown as ServerSettings;
  const settings = yield* Ref.make(snapshot(initialAccess));
  const setAccess = (usageAccess: "allowed" | "denied" | undefined) =>
    Ref.set(settings, snapshot(usageAccess));
  const path = yield* Path.Path;
  const digest = yield* Digest.Digest;
  const stateDir = yield* fileSystem.makeTempDirectoryScoped({ prefix: "antigravity-usage-" });
  const { profile } = yield* resolveAntigravityInstanceDirectories(stateDir, instanceId);
  const conversations = path.join(profile, "antigravity-acp", "conversations");
  yield* fileSystem.makeDirectory(conversations, { recursive: true });
  const events = yield* Queue.unbounded<ProviderAdapter.ProviderAdapterEvent>();
  const subscriptionsClosed = yield* Ref.make(0);
  const subscribeEvents: ProviderAdapter.ProviderAdapterSessionRuntime["subscribeEvents"] =
    subscriptionEvents === undefined
      ? undefined
      : (accept) =>
          Effect.succeed({
            events: Stream.fromIterable(
              accept === undefined ? subscriptionEvents : subscriptionEvents.filter(accept),
            ),
            close: Ref.update(subscriptionsClosed, (count) => count + 1),
          });
  const runtime = {
    events: Stream.fromQueue(events),
    ...(subscribeEvents === undefined ? {} : { subscribeEvents }),
    startTurn: () => Effect.void,
    compactThread: () => Effect.void,
  } as unknown as ProviderAdapter.ProviderAdapterSessionRuntime;
  const adapter = yield* withAntigravityTurnUsage(
    {
      openSession: () => Effect.succeed(runtime),
    } as unknown as ProviderAdapter.ProviderAdapter["Service"],
    {
      instanceId,
      digest,
      fileSystem: {
        ...fileSystem,
        exists: (path) =>
          Ref.update(databaseChecks, (count) => count + 1).pipe(
            Effect.andThen(fileSystem.exists(path)),
          ),
      },
      path,
      host: {
        paths: { stateDir },
        settings: {
          withSnapshot: (use: (settings: ServerSettings) => Effect.Effect<unknown>) =>
            Ref.get(settings).pipe(Effect.flatMap(use)),
        },
      } as unknown as ProviderHost.ProviderHost["Service"],
    },
  );
  const session = yield* adapter.openSession({} as ProviderAdapter.ProviderAdapterOpenSessionInput);
  const input = {
    providerThread,
    modelSelection,
  } as unknown as ProviderAdapter.ProviderAdapterTurnInput;
  const startTurn = (message?: {
    readonly text: string;
    readonly attachments: ReadonlyArray<never>;
  }) =>
    session.startTurn(
      message === undefined
        ? input
        : ({
            ...input,
            message,
          } as unknown as ProviderAdapter.ProviderAdapterTurnInput),
    );
  const compactThread = () => session.compactThread!(input);
  const emit = (
    emitted: ReadonlyArray<ProviderAdapter.ProviderAdapterEvent>,
    outputs = emitted.length,
  ) =>
    Effect.gen(function* () {
      yield* Queue.offerAll(events, emitted);
      return yield* session.events.pipe(Stream.take(outputs), Stream.runCollect);
    });
  return {
    database: path.join(conversations, `${sessionId}.db`),
    startTurn,
    compactThread,
    databaseChecks,
    subscribeEvents: session.subscribeEvents,
    subscriptionsClosed,
    setAccess,
    emit,
  };
});

const layer = Layer.mergeAll(NodeServices.layer, NodeCrypto.layer);

it.effect.each(["startTurn", "compactThread"] as const)(
  "reports the first generation (idx=0) on a fresh session after %s",
  (operation) =>
    Effect.gen(function* () {
      const { database, emit, ...turns } = yield* setup("allowed");
      yield* turns[operation]();
      yield* insertGeneration(database, finalRequest);
      const [, settled] = yield* emit([
        threadEvent(contextUsage, "2026-10-27T14:59:00.000Z"),
        turnEvent("provider-turn:1", "completed", DateTime.makeUnsafe("2026-10-27T15:00:00.000Z")),
      ]);
      assert.deepStrictEqual(tokenUsageOf(settled), finalRequestUsage("2026-10-27T15:00:00.000Z"));
    }).pipe(Effect.scoped, Effect.provide(layer)),
);

it.effect.each([false, true])(
  "enriches subscriptions without losing their optional filter (filtered: %s)",
  (filtered) =>
    Effect.gen(function* () {
      const updatedAt = "2026-10-27T15:00:00.000Z";
      const other = turnEvent("provider-turn:other", "running");
      const target = turnEvent("provider-turn:target", "completed", DateTime.makeUnsafe(updatedAt));
      const { database, startTurn, subscribeEvents, subscriptionsClosed } = yield* setup(
        "allowed",
        [threadEvent(contextUsage, updatedAt), other, target],
      );
      yield* startTurn();
      yield* insertGeneration(database, finalRequest);
      const subscription = yield* subscribeEvents!(
        filtered
          ? (event) =>
              event.type !== "provider_turn.updated" ||
              event.providerTurn.id !== ProviderTurnId.make("provider-turn:other")
          : undefined,
      );
      const events = yield* Stream.runCollect(subscription.events);
      assert.lengthOf(events, filtered ? 2 : 3);
      assert.deepStrictEqual(tokenUsageOf(events.at(-1)), finalRequestUsage(updatedAt));
      yield* subscription.close;
      assert.strictEqual(yield* Ref.get(subscriptionsClosed), 1);
    }).pipe(Effect.scoped, Effect.provide(layer)),
);

it.effect("reports the turn's newest generation as its last request", () =>
  Effect.gen(function* () {
    const { database, startTurn, emit } = yield* setup("allowed");
    yield* insertGeneration(
      database,
      generation({ uncached: 1, output: 1, creation: 0, cached: 0 }),
    );
    yield* startTurn();
    yield* insertGeneration(
      database,
      generation({ uncached: 90_000, output: 50, creation: 0, cached: 0 }),
    );
    yield* insertGeneration(database, finalRequest);
    const [, settled] = yield* emit([
      threadEvent(contextUsage, "2026-10-27T14:59:00.000Z"),
      turnEvent("provider-turn:1", "completed", DateTime.makeUnsafe("2026-10-27T15:00:00.000Z")),
    ]);
    assert.deepStrictEqual(tokenUsageOf(settled), finalRequestUsage("2026-10-27T15:00:00.000Z"));
  }).pipe(Effect.scoped, Effect.provide(layer)),
);

it.effect("follows the live context size while a turn runs", () =>
  Effect.gen(function* () {
    const { startTurn, emit } = yield* setup("allowed");
    yield* startTurn();
    const [running, threadUpdate, refreshed] = yield* emit(
      [
        turnEvent("provider-turn:1", "running"),
        threadEvent({ usedTokens: 130_000, maxTokens: 1_048_576 }, "2026-10-27T15:01:00.000Z"),
      ],
      3,
    );
    assert.isUndefined(tokenUsageOf(running));
    assert.strictEqual(threadUpdate?.type, "provider_thread.updated");
    assert.strictEqual(
      refreshed?.type === "provider_turn.updated" && refreshed.providerTurn.status,
      "running",
    );
    // Zero request counters update the context without replacing the last request.
    assert.deepStrictEqual(tokenUsageOf(refreshed), {
      cacheScopeKey: "antigravity:gemini-3.1-pro-high",
      usedTokens: 130_000,
      maxTokens: 1_048_576,
      inputTokens: 0,
      updatedAt: "2026-10-27T15:01:00.000Z",
    });
  }).pipe(Effect.scoped, Effect.provide(layer)),
);

it.effect("repeats a settled turn's report and gives a later turn only its own generation", () =>
  Effect.gen(function* () {
    const { database, startTurn, emit } = yield* setup("allowed");
    yield* startTurn();
    yield* insertGeneration(database, finalRequest);
    const completedAt = DateTime.makeUnsafe("2026-10-27T15:00:00.000Z");
    const [, first, repeated, compaction] = yield* emit([
      threadEvent(contextUsage, "2026-10-27T14:59:00.000Z"),
      turnEvent("provider-turn:1", "completed", completedAt),
      turnEvent("provider-turn:1", "completed", completedAt),
      turnEvent("provider-turn:2", "completed", DateTime.makeUnsafe("2026-10-27T15:02:00.000Z")),
    ]);
    assert.deepStrictEqual(tokenUsageOf(first), finalRequestUsage("2026-10-27T15:00:00.000Z"));
    assert.deepStrictEqual(tokenUsageOf(repeated), tokenUsageOf(first));
    assert.deepStrictEqual(tokenUsageOf(compaction), {
      cacheScopeKey: "antigravity:gemini-3.1-pro-high",
      usedTokens: 120_000,
      maxTokens: 1_048_576,
      inputTokens: 0,
      updatedAt: "2026-10-27T15:02:00.000Z",
    });
  }).pipe(Effect.scoped, Effect.provide(layer)),
);

it.effect("leaves a turn without a generation or known context without usage", () =>
  Effect.gen(function* () {
    const { database, startTurn, emit } = yield* setup("allowed");
    yield* insertGeneration(database, finalRequest);
    yield* startTurn();
    const [settled] = yield* emit([
      turnEvent("provider-turn:2", "interrupted", DateTime.makeUnsafe("2026-10-27T15:05:00Z")),
    ]);
    assert.strictEqual(settled?.type, "provider_turn.updated");
    assert.isUndefined(tokenUsageOf(settled));
  }).pipe(Effect.scoped, Effect.provide(layer)),
);

it.effect.each([undefined, "denied"] as const)(
  "does not probe the database without exact-instance consent (%s), but keeps ACP usage",
  (access) =>
    Effect.gen(function* () {
      const { database, databaseChecks, emit, startTurn } = yield* setup(access);
      yield* insertGeneration(database, finalRequest);
      yield* startTurn();
      const [, settled] = yield* emit([
        threadEvent(contextUsage, "2026-10-27T14:59:00.000Z"),
        turnEvent("provider-turn:1", "completed", DateTime.makeUnsafe("2026-10-27T15:00:00.000Z")),
      ]);
      assert.strictEqual(yield* Ref.get(databaseChecks), 0);
      assert.strictEqual(tokenUsageOf(settled)?.usedTokens, contextUsage.usedTokens);
      assert.strictEqual(tokenUsageOf(settled)?.cachedInputTokens, undefined);
    }).pipe(Effect.scoped, Effect.provide(layer)),
);

it.effect.each([false, true])("checks consent again at settlement (replayed: %s)", (replayed) =>
  Effect.gen(function* () {
    const { setAccess, database, databaseChecks, emit, startTurn } = yield* setup("allowed");
    yield* startTurn();
    yield* insertGeneration(database, finalRequest);
    const done = turnEvent(
      "provider-turn:1",
      "completed",
      DateTime.makeUnsafe("2026-10-27T15:00:00.000Z"),
    );
    yield* emit([threadEvent(contextUsage, "2026-10-27T14:59:00.000Z")]);
    if (replayed) {
      const [settled] = yield* emit([done]);
      assert.strictEqual(tokenUsageOf(settled)?.cachedInputTokens, 117_500);
    }
    const checked = yield* Ref.get(databaseChecks);
    yield* setAccess("denied");
    const [revoked] = yield* emit([done]);
    assert.strictEqual(yield* Ref.get(databaseChecks), checked);
    assert.strictEqual(tokenUsageOf(revoked)?.usedTokens, contextUsage.usedTokens);
    assert.strictEqual(tokenUsageOf(revoked)?.cachedInputTokens, undefined);
  }).pipe(Effect.scoped, Effect.provide(layer)),
);

it.effect("does not read generations from a consent gap after access is granted again", () =>
  Effect.gen(function* () {
    const { setAccess, database, databaseChecks, emit, startTurn } = yield* setup("allowed");
    yield* startTurn();
    const checked = yield* Ref.get(databaseChecks);
    yield* setAccess("denied");
    yield* insertGeneration(database, finalRequest);
    yield* setAccess("allowed");
    const [, settled] = yield* emit([
      threadEvent(contextUsage, "2026-10-27T14:59:00.000Z"),
      turnEvent("provider-turn:1", "completed", DateTime.makeUnsafe("2026-10-27T15:00:00.000Z")),
    ]);
    assert.strictEqual(yield* Ref.get(databaseChecks), checked);
    assert.strictEqual(tokenUsageOf(settled)?.usedTokens, contextUsage.usedTokens);
    assert.strictEqual(tokenUsageOf(settled)?.cachedInputTokens, undefined);
  }).pipe(Effect.scoped, Effect.provide(layer)),
);

it.effect.each(["compactThread", "slashCommand"] as const)(
  "does not stamp pre-compaction context usage onto a %s turn",
  (mode) =>
    Effect.gen(function* () {
      const { database, startTurn, compactThread, emit } = yield* setup("allowed");
      yield* startTurn();
      yield* insertGeneration(database, finalRequest);
      yield* emit([
        threadEvent(contextUsage, "2026-10-27T14:59:00.000Z"),
        turnEvent("provider-turn:1", "completed", DateTime.makeUnsafe("2026-10-27T15:00:00.000Z")),
      ]);

      if (mode === "compactThread") {
        yield* compactThread();
      } else {
        yield* startTurn({ text: "/compact", attachments: [] });
      }
      // Antigravity emits usage_update for the compaction prompt itself and writes no gen_metadata.
      const emitted = yield* emit([
        turnEvent("provider-turn:2", "running"),
        threadEvent({ usedTokens: 309_613, maxTokens: 1_048_576 }, "2026-10-27T15:05:00.000Z"),
        compactionEvent("completed", "2026-10-27T15:05:01.000Z"),
        turnEvent("provider-turn:2", "completed", DateTime.makeUnsafe("2026-10-27T15:05:01.000Z")),
        threadEvent(null, "2026-10-27T15:05:01.000Z"),
      ]);
      const turnUpdates = emitted.filter((event) => event.type === "provider_turn.updated");
      assert.strictEqual(turnUpdates.length, 2);
      for (const update of turnUpdates) {
        assert.isUndefined(tokenUsageOf(update));
      }
    }).pipe(Effect.scoped, Effect.provide(layer)),
);

it.effect(
  "preserves pre-compaction generation counters on mid-turn compaction while keeping them before compactedAt",
  () =>
    Effect.gen(function* () {
      const { database, startTurn, emit } = yield* setup("allowed");
      yield* startTurn();
      yield* insertGeneration(database, finalRequest);
      const compactedAt = "2026-10-27T15:01:00.000Z";
      const emitted = yield* emit(
        [
          turnEvent("provider-turn:1", "running"),
          threadEvent(contextUsage, "2026-10-27T15:00:00.000Z"),
          compactionEvent("completed", compactedAt),
          turnEvent("provider-turn:1", "completed", DateTime.makeUnsafe(compactedAt)),
        ],
        5,
      );
      const settled = emitted.at(-1);
      assert.strictEqual(settled?.type, "provider_turn.updated");
      const settledUsage = tokenUsageOf(settled);
      assert.deepStrictEqual(settledUsage, {
        cacheScopeKey: "antigravity:gemini-3.1-pro-high",
        usedTokens: 120_300,
        inputTokens: 120_000,
        cachedInputTokens: 117_500,
        cacheCreationTokens: 500,
        outputTokens: 300,
        reasoningOutputTokens: 0,
        updatedAt: "2026-10-27T15:00:59.999Z",
      });
      assert.isTrue(Date.parse(settledUsage!.updatedAt) < Date.parse(compactedAt));
      assert.strictEqual(
        deriveCacheHud(driver, [settledUsage!], modelSelection, compactedAt)?.compactedAt,
        compactedAt,
      );

      // A subsequent turn with a new generation after compaction reports the fresh post-compaction size.
      yield* startTurn();
      const postCompaction = generation({
        uncached: 42_000,
        output: 800,
        creation: 0,
        cached: 0,
      });
      yield* insertGeneration(database, postCompaction);
      const [, postSettled] = yield* emit([
        threadEvent({ usedTokens: 42_800, maxTokens: 1_048_576 }, "2026-10-27T15:02:00.000Z"),
        turnEvent("provider-turn:2", "completed", DateTime.makeUnsafe("2026-10-27T15:02:01.000Z")),
      ]);
      assert.deepStrictEqual(tokenUsageOf(postSettled), {
        cacheScopeKey: "antigravity:gemini-3.1-pro-high",
        usedTokens: 42_800,
        maxTokens: 1_048_576,
        inputTokens: 42_000,
        cachedInputTokens: 0,
        cacheCreationTokens: 0,
        outputTokens: 800,
        reasoningOutputTokens: 0,
        updatedAt: "2026-10-27T15:02:01.000Z",
      });
    }).pipe(Effect.scoped, Effect.provide(layer)),
);

it.effect("reports a same-turn post-compaction generation at the settlement timestamp", () =>
  Effect.gen(function* () {
    const { database, startTurn, emit } = yield* setup("allowed");
    yield* startTurn();
    yield* insertGeneration(database, finalRequest);
    const compactedAt = "2026-10-27T15:01:00.000Z";
    yield* emit(
      [
        turnEvent("provider-turn:1", "running"),
        threadEvent(contextUsage, "2026-10-27T15:00:00.000Z"),
        compactionEvent("completed", compactedAt),
      ],
      4,
    );
    yield* insertGeneration(
      database,
      generation({ uncached: 42_000, output: 800, creation: 0, cached: 0 }),
    );
    const emitted = yield* emit(
      [
        threadEvent({ usedTokens: 42_800, maxTokens: 1_048_576 }, "2026-10-27T15:01:30.000Z"),
        turnEvent("provider-turn:1", "completed", DateTime.makeUnsafe("2026-10-27T15:01:31.000Z")),
      ],
      3,
    );
    const settledUsage = tokenUsageOf(emitted.at(-1));
    assert.deepStrictEqual(settledUsage, {
      cacheScopeKey: "antigravity:gemini-3.1-pro-high",
      usedTokens: 42_800,
      maxTokens: 1_048_576,
      inputTokens: 42_000,
      cachedInputTokens: 0,
      cacheCreationTokens: 0,
      outputTokens: 800,
      reasoningOutputTokens: 0,
      updatedAt: "2026-10-27T15:01:31.000Z",
    });
    assert.strictEqual(
      deriveCacheHud(driver, [settledUsage!], modelSelection, compactedAt)?.usage.usedTokens,
      42_800,
    );
  }).pipe(Effect.scoped, Effect.provide(layer)),
);

it.effect("clears tracked contextUsage when provider_thread.updated reports null", () =>
  Effect.gen(function* () {
    const { startTurn, emit } = yield* setup("allowed");
    yield* startTurn();
    const [, , settled] = yield* emit([
      threadEvent(contextUsage, "2026-10-27T15:00:00.000Z"),
      threadEvent(null, "2026-10-27T15:01:00.000Z"),
      turnEvent("provider-turn:1", "completed", DateTime.makeUnsafe("2026-10-27T15:01:00.000Z")),
    ]);
    assert.strictEqual(settled?.type, "provider_turn.updated");
    assert.isUndefined(tokenUsageOf(settled));
  }).pipe(Effect.scoped, Effect.provide(layer)),
);
