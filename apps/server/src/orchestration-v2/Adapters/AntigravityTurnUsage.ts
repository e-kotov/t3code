import { resolveProviderInstanceEnabled } from "@t3tools/contracts";
import type {
  ModelSelection,
  OrchestrationV2ProviderTurnTokenUsage,
  ProviderInstanceId,
  ServerSettings,
  ThreadTokenUsageSnapshot,
} from "@t3tools/contracts";
import type * as ProviderAdapter from "@t3tools/provider-core/server/ProviderAdapter";
import type * as ProviderHost from "@t3tools/provider-core/server/ProviderHost";
import * as NodeSqliteClient from "@t3tools/shared/nodeSqliteClient";
import * as Digest from "effect/crypto/Digest";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import * as SqlClient from "effect/sql/SqlClient";

import { resolveAntigravityInstanceDirectories } from "../../provider/antigravityAuthSupport.ts";
import { metadata, usageCandidates } from "../../provider/Drivers/antigravityUsageReader.ts";

// Fork-owned, mounted by AntigravityAdapterV2.ts. ACP reports context size only, so the
// cache counts come from the session's newest gen_metadata row when a turn settles.
// Like Claude's, a report describes the last request, not the sum of the turn's requests.

type Adapter = ProviderAdapter.ProviderAdapterV2["Service"];
type SessionRuntime = ProviderAdapter.ProviderAdapterV2SessionRuntime;
type AdapterEvent = ProviderAdapter.ProviderAdapterV2Event;
type TurnEvent = Extract<AdapterEvent, { readonly type: "provider_turn.updated" }>;
type TokenUsage = OrchestrationV2ProviderTurnTokenUsage;

interface ThreadUsage {
  sessionId: string | undefined;
  // Rows at or below it belong to earlier turns, so a turn without a generation inherits none.
  baseline?: { readonly epoch: symbol; rowId: number };
  readonly modelSelection: ModelSelection;
  contextUsage: ThreadTokenUsageSnapshot | null;
  running: TurnEvent | undefined;
  // Repeated terminal updates for one turn must carry the same report.
  settled: { readonly turnId: string; readonly usage: TokenUsage | undefined } | undefined;
}

class AntigravityTurnUsageDecodeError extends Schema.TaggedError<AntigravityTurnUsageDecodeError>()(
  "AntigravityTurnUsageDecodeError",
  {
    filename: Schema.String,
    cause: Schema.Defect(),
  },
) {
  override get message(): string {
    return `Antigravity usage could not be decoded from ${this.filename}.`;
  }
}

const SETTLED_STATUSES: ReadonlySet<string> = new Set([
  "completed",
  "interrupted",
  "failed",
  "cancelled",
]);

const firstGenerationRow = Effect.fn("AntigravityTurnUsage.firstGenerationRow")(function* <
  A extends object,
>(filename: string, query: string) {
  const rows = yield* Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql.unsafe("PRAGMA busy_timeout = 100");
    return yield* sql.unsafe<A>(query);
  }).pipe(Effect.provide(NodeSqliteClient.layer({ filename, readonly: true })));
  return rows[0];
});

/** A session without a database or generations yet starts from -1 (Antigravity's first generation is idx=0). */
const latestAntigravityGenerationRowId = Effect.fn("latestAntigravityGenerationRowId")(function* (
  filename: string,
) {
  const fileSystem = yield* FileSystem.FileSystem;
  if (!(yield* fileSystem.exists(filename))) return -1;
  const row = yield* firstGenerationRow<{ readonly row_id: number | null }>(
    filename,
    "SELECT MAX(rowid) AS row_id FROM gen_metadata",
  );
  return row?.row_id ?? -1;
});

/** Decodes only the newest row; the usage reader's scan decodes the whole conversation. */
const readLatestAntigravityGeneration = Effect.fn("readLatestAntigravityGeneration")(function* (
  filename: string,
  sessionId: string,
) {
  const fileSystem = yield* FileSystem.FileSystem;
  if (!(yield* fileSystem.exists(filename))) return undefined;
  const row = yield* firstGenerationRow<{ readonly row_id: number; readonly data: unknown }>(
    filename,
    "SELECT rowid AS row_id, data FROM gen_metadata ORDER BY rowid DESC LIMIT 1",
  );
  const data = row?.data;
  if (row === undefined || !(data instanceof Uint8Array)) return undefined;
  const candidate = yield* Effect.try({
    try: () =>
      usageCandidates(sessionId, [{ idx: 0, entry: metadata(data, false) }], [], null, 0)[0],
    catch: (cause) => new AntigravityTurnUsageDecodeError({ filename, cause }),
  });
  return candidate === undefined
    ? undefined
    : { rowId: row.row_id, totals: candidate.record.totals };
});

function antigravityTurnTokenUsage(input: {
  readonly totals: {
    readonly uncachedInputTokens: number;
    readonly cachedInputTokens: number;
    readonly cacheCreationTokens: number;
    readonly outputTokens: number;
    readonly reasoningTokens: number;
  };
  readonly contextUsage: ThreadTokenUsageSnapshot | null;
  readonly modelSelection: ModelSelection;
  readonly updatedAt: string;
}): TokenUsage {
  const { totals, contextUsage } = input;
  // Same convention as Claude: input includes cache reads and writes.
  const inputTokens =
    totals.uncachedInputTokens + totals.cachedInputTokens + totals.cacheCreationTokens;
  const maxTokens = contextUsage?.maxTokens;
  return {
    cacheScopeKey: `${input.modelSelection.instanceId}:${input.modelSelection.model}`,
    usedTokens: contextUsage?.usedTokens ?? inputTokens + totals.outputTokens,
    ...(maxTokens === undefined ? {} : { maxTokens }),
    inputTokens,
    cachedInputTokens: totals.cachedInputTokens,
    cacheCreationTokens: totals.cacheCreationTokens,
    outputTokens: totals.outputTokens,
    reasoningOutputTokens: totals.reasoningTokens,
    updatedAt: input.updatedAt,
  };
}

// Zero request counters keep the last request's cache counts while the context size moves on,
// as Codex compaction reports do; newer turn usage outranks the provider's live contextUsage.
function contextOnlyTokenUsage(thread: ThreadUsage, updatedAt: string): TokenUsage | undefined {
  const contextUsage = thread.contextUsage;
  if (contextUsage === null) return undefined;
  return {
    cacheScopeKey: `${thread.modelSelection.instanceId}:${thread.modelSelection.model}`,
    usedTokens: contextUsage.usedTokens,
    ...(contextUsage.maxTokens === undefined ? {} : { maxTokens: contextUsage.maxTokens }),
    inputTokens: 0,
    updatedAt,
  };
}

const withTokenUsage = (event: TurnEvent, tokenUsage: TokenUsage | undefined): TurnEvent =>
  tokenUsage === undefined
    ? event
    : { ...event, providerTurn: { ...event.providerTurn, tokenUsage } };

export const withAntigravityTurnUsage = Effect.fn("withAntigravityTurnUsage")(function* (
  adapter: Adapter,
  services: {
    readonly instanceId: ProviderInstanceId;
    readonly digest?: Digest.Digest["Service"];
    readonly fileSystem: FileSystem.FileSystem;
    readonly path: Path.Path;
    readonly host: ProviderHost.ProviderHost["Service"];
  },
) {
  const digest = services.digest ?? (yield* Digest.Digest);
  const directories = yield* resolveAntigravityInstanceDirectories(
    services.host.paths.stateDir,
    services.instanceId,
  ).pipe(
    Effect.provideService(Digest.Digest, digest),
    Effect.provideService(Path.Path, services.path),
    Effect.option,
  );
  if (Option.isNone(directories)) return adapter;
  const conversations = services.path.join(
    directories.value.profile,
    "antigravity-acp",
    "conversations",
  );
  const database = (sessionId: string) => services.path.join(conversations, `${sessionId}.db`);
  const quietly = <A, E>(effect: Effect.Effect<A, E, FileSystem.FileSystem>, fallback: A) =>
    effect.pipe(
      Effect.provideService(FileSystem.FileSystem, services.fileSystem),
      Effect.tapCause((cause) =>
        Effect.logDebug("Could not read Antigravity generation usage.", cause),
      ),
      Effect.orElseSucceed(() => fallback),
    );

  // Materialized snapshots are replaced on settings changes. Use their identity as a
  // conservative epoch so even an unobserved revoke/regrant invalidates the old baseline.
  const usageEpochs = new WeakMap<ServerSettings, symbol>();
  const withHistoryAccess = <A>(
    read: (epoch: symbol) => Effect.Effect<A>,
  ): Effect.Effect<A | undefined> =>
    services.host.settings
      ?.withSnapshot?.((settings) => {
        const instance = settings.providerInstances[services.instanceId];
        if (
          instance?.driver !== "antigravity" ||
          !resolveProviderInstanceEnabled(instance) ||
          instance.usageAccess !== "allowed"
        )
          return Effect.undefined;
        let epoch = usageEpochs.get(settings);
        if (epoch === undefined) {
          epoch = Symbol();
          usageEpochs.set(settings, epoch);
        }
        return read(epoch);
      })
      .pipe(Effect.orElseSucceed(() => undefined)) ?? Effect.undefined;

  const wrapRuntime = (runtime: SessionRuntime): SessionRuntime => {
    const threads = new Map<string, ThreadUsage>();
    const settle = Effect.fn("AntigravityTurnUsage.settle")(function* (
      thread: ThreadUsage,
      event: TurnEvent,
    ) {
      const turnId = event.providerTurn.id;
      const updatedAt = DateTime.formatIso(event.providerTurn.completedAt ?? (yield* DateTime.now));
      const usage =
        (yield* withHistoryAccess((epoch) =>
          Effect.gen(function* () {
            const baseline = thread.baseline;
            if (baseline?.epoch !== epoch) return undefined;
            if (thread.settled?.turnId === turnId) return thread.settled.usage;
            const generation =
              thread.sessionId === undefined
                ? undefined
                : yield* quietly(
                    readLatestAntigravityGeneration(database(thread.sessionId), thread.sessionId),
                    undefined,
                  );
            if (generation === undefined || generation.rowId <= baseline.rowId) return undefined;
            baseline.rowId = generation.rowId;
            return antigravityTurnTokenUsage({
              totals: generation.totals,
              contextUsage: thread.contextUsage,
              modelSelection: thread.modelSelection,
              updatedAt,
            });
          }),
        )) ?? contextOnlyTokenUsage(thread, updatedAt);
      thread.settled = { turnId, usage };
      return usage;
    });
    const enrich = Effect.fn("AntigravityTurnUsage.enrich")(function* (
      event: AdapterEvent,
    ): Effect.fn.Return<ReadonlyArray<AdapterEvent>> {
      if (event.type === "provider_thread.updated") {
        const thread = threads.get(event.providerThread.id);
        if (thread === undefined) return [event];
        thread.sessionId ??= event.providerThread.nativeThreadRef?.nativeId ?? undefined;
        const next = event.providerThread.contextUsage ?? null;
        const previous = thread.contextUsage;
        if (next === null) return [event];
        thread.contextUsage = next;
        const running = thread.running;
        if (
          running === undefined ||
          (next.usedTokens === previous?.usedTokens && next.maxTokens === previous?.maxTokens)
        ) {
          return [event];
        }
        const usage = contextOnlyTokenUsage(
          thread,
          DateTime.formatIso(event.providerThread.updatedAt),
        );
        return [event, withTokenUsage(running, usage)];
      }
      if (event.type !== "provider_turn.updated" || event.providerTurn.tokenUsage !== undefined) {
        return [event];
      }
      const thread = threads.get(event.providerTurn.providerThreadId);
      if (thread === undefined) return [event];
      if (!SETTLED_STATUSES.has(event.providerTurn.status)) {
        thread.running = event;
        return [event];
      }
      if (thread.running?.providerTurn.id === event.providerTurn.id) thread.running = undefined;
      return [withTokenUsage(event, yield* settle(thread, event))];
    });
    const enrichStream = <E>(events: Stream.Stream<AdapterEvent, E>) =>
      events.pipe(Stream.mapEffect(enrich), Stream.flattenIterable);
    const withTurnUsage = (send: ProviderAdapter.ProviderAdapterV2SessionRuntime["startTurn"]) =>
      Effect.fn("AntigravityTurnUsage.startTurn")(function* (
        turnInput: ProviderAdapter.ProviderAdapterV2TurnInput,
      ) {
        const sessionId = turnInput.providerThread.nativeThreadRef?.nativeId ?? undefined;
        const baseline = yield* withHistoryAccess((epoch) =>
          (sessionId === undefined
            ? Effect.succeed(-1)
            : quietly(latestAntigravityGenerationRowId(database(sessionId)), -1)
          ).pipe(Effect.map((rowId) => ({ epoch, rowId }))),
        );
        threads.set(turnInput.providerThread.id, {
          sessionId,
          ...(baseline === undefined ? {} : { baseline }),
          modelSelection: turnInput.modelSelection,
          contextUsage: turnInput.providerThread.contextUsage ?? null,
          running: undefined,
          settled: undefined,
        });
        return yield* send(turnInput);
      });
    const subscribeEvents = runtime.subscribeEvents;
    return {
      ...runtime,
      events: enrichStream(runtime.events),
      ...(subscribeEvents === undefined
        ? {}
        : {
            subscribeEvents: (accept) =>
              subscribeEvents(accept).pipe(
                Effect.map((subscription) => ({
                  ...subscription,
                  events: enrichStream(subscription.events),
                })),
              ),
          }),
      startTurn: withTurnUsage(runtime.startTurn),
      ...(runtime.compactThread === undefined
        ? {}
        : { compactThread: withTurnUsage(runtime.compactThread) }),
    };
  };

  return {
    ...adapter,
    openSession: (input: ProviderAdapter.ProviderAdapterV2OpenSessionInput) =>
      adapter.openSession(input).pipe(Effect.map(wrapRuntime)),
  } satisfies Adapter;
});
