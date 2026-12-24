import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type {
  ThreadReference,
  ThreadReferenceKind,
  ThreadReferences,
} from "@t3tools/contracts/fork/threadTree";
import type { OrchestrationV2DomainEvent } from "@t3tools/contracts/orchestrationV2";
import * as NodeSqliteClient from "@t3tools/shared/nodeSqliteClient";
import { resolveT3McpToolId } from "@t3tools/shared/t3McpToolPresentation";
import * as DateTime from "effect/DateTime";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Schedule from "effect/Schedule";
import * as Stream from "effect/Stream";
import * as SqlClient from "effect/sql/SqlClient";

import * as ServerEnvironment from "../environment/ServerEnvironment.ts";
import { EVENT_LOG_PRUNED_THROUGH } from "../persistence/OrchestrationEventStore.ts";
import { forkParked } from "../serverActivation.ts";
import * as EventSink from "./EventSink.ts";
import {
  messageReferences,
  turnItemReferences,
  type ExtractedReference,
  type StoredReferenceKind,
} from "./threadReferenceExtraction.ts";

/**
 * Raise when extraction or the table changes, so every environment rebuilds its table from history
 * once. 2: rows carry the run that recorded them, so a rewind hides them.
 */
const EXTRACTION_VERSION = 2;
const BACKFILL_PAGE_ROWS = 400;
/** A restart replays at most this many events, which the per-item replace makes harmless. */
const SEQUENCE_SAVE_EVERY = 200;

const STATE_VERSION = "version";
const STATE_SEQUENCE = "sequence";
const STATE_READY = "ready";

interface ReferenceRow {
  readonly source_environment_id: string;
  readonly source_thread_id: string;
  readonly target_environment_id: string;
  readonly target_thread_id: string;
  readonly kind: StoredReferenceKind;
  readonly count: number;
  readonly last_at: string;
}

const ensureSchema = Effect.fn("ThreadReferenceIndex.ensureSchema")(function* (
  sql: SqlClient.SqlClient,
) {
  // Fork-owned tables, created here rather than in a numbered migration upstream would collide with.
  yield* sql`
      CREATE TABLE IF NOT EXISTS fork_thread_references (
        source_item_id TEXT NOT NULL,
        recorded_thread_id TEXT NOT NULL,
        run_id TEXT,
        source_environment_id TEXT NOT NULL,
        source_thread_id TEXT NOT NULL,
        target_environment_id TEXT NOT NULL,
        target_thread_id TEXT NOT NULL,
        kind TEXT NOT NULL,
        at TEXT NOT NULL,
        PRIMARY KEY (
          source_item_id, source_environment_id, source_thread_id,
          target_environment_id, target_thread_id, kind
        )
      ) WITHOUT ROWID
    `;
  yield* sql`
      CREATE INDEX IF NOT EXISTS fork_thread_references_target
      ON fork_thread_references(target_environment_id, target_thread_id)
    `;
  yield* sql`
      CREATE INDEX IF NOT EXISTS fork_thread_references_source
      ON fork_thread_references(source_environment_id, source_thread_id)
    `;
  yield* sql`
      CREATE TABLE IF NOT EXISTS fork_thread_reference_state (
        key TEXT PRIMARY KEY,
        value INTEGER NOT NULL
      )
    `;
});

const readState = (sql: SqlClient.SqlClient, key: string) =>
  sql<{ readonly value: number }>`
    SELECT value FROM fork_thread_reference_state WHERE key = ${key}
  `.pipe(Effect.map((rows) => rows[0]?.value));

const writeState = (sql: SqlClient.SqlClient, key: string, value: number) =>
  sql`
    INSERT INTO fork_thread_reference_state (key, value) VALUES (${key}, ${value})
    ON CONFLICT (key) DO UPDATE SET value = excluded.value
  `;

const messageItemId = (id: string) => `message:${id}`;
const turnItemId = (id: string) => `item:${id}`;

/** Replaces what one message or item recorded, so a later update of it never adds a duplicate. */
const replaceSource = Effect.fn("ThreadReferenceIndex.replaceSource")(function* (
  sql: SqlClient.SqlClient,
  source: {
    readonly itemId: string;
    readonly recordedThreadId: string;
    readonly runId: string | null;
    readonly at: string;
    readonly references: ReadonlyArray<ExtractedReference>;
  },
) {
  yield* sql`DELETE FROM fork_thread_references WHERE source_item_id = ${source.itemId}`;
  for (const reference of source.references) {
    yield* sql`
        INSERT OR IGNORE INTO fork_thread_references (
          source_item_id, recorded_thread_id, run_id, source_environment_id, source_thread_id,
          target_environment_id, target_thread_id, kind, at
        ) VALUES (
          ${source.itemId}, ${source.recordedThreadId}, ${source.runId},
          ${reference.source.environmentId}, ${reference.source.threadId},
          ${reference.target.environmentId}, ${reference.target.threadId},
          ${reference.kind}, ${source.at}
        )
      `;
  }
});

const parsePayload = (payload: string): Record<string, unknown> | null => {
  try {
    const value: unknown = JSON.parse(payload);
    return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

/**
 * Reads the stored history once. Only rows that can name another thread are read: finished
 * messages that carry a link, chip or sender, and completed T3 thread tool calls.
 */
const backfill = Effect.fn("ThreadReferenceIndex.backfill")(function* (
  sql: SqlClient.SqlClient,
  here: EnvironmentId,
) {
  let afterRowId = 0;
  while (true) {
    const rows = yield* sql<{
      readonly row_id: number;
      readonly message_id: string;
      readonly thread_id: string;
      readonly run_id: string | null;
      readonly updated_at: string;
      readonly payload_json: string;
    }>`
        SELECT rowid AS row_id, message_id, thread_id, run_id, updated_at, payload_json
        FROM orchestration_v2_projection_messages
        WHERE rowid > ${afterRowId}
          AND streaming = 0
          AND (
            instr(payload_json, 't3-thread://') > 0
            OR instr(payload_json, '/threads/') > 0
            OR instr(payload_json, '"senderThreadId"') > 0
            OR instr(payload_json, '"linkedSender"') > 0
            OR instr(payload_json, '"kind":"thread"') > 0
          )
        ORDER BY rowid
        LIMIT ${BACKFILL_PAGE_ROWS}
      `.pipe(NodeSqliteClient.readOnly);
    if (rows.length === 0) break;
    yield* sql.withTransaction(
      Effect.forEach(
        rows,
        (row) => {
          const payload = parsePayload(row.payload_json);
          if (payload === null) return Effect.void;
          return replaceSource(sql, {
            itemId: messageItemId(row.message_id),
            recordedThreadId: row.thread_id,
            runId: row.run_id,
            at: row.updated_at,
            references: messageReferences(here, { ...payload, threadId: row.thread_id }),
          });
        },
        { discard: true },
      ),
    );
    afterRowId = rows[rows.length - 1]?.row_id ?? Number.MAX_SAFE_INTEGER;
  }

  afterRowId = 0;
  while (true) {
    const rows = yield* sql<{
      readonly row_id: number;
      readonly turn_item_id: string;
      readonly thread_id: string;
      readonly run_id: string | null;
      readonly updated_at: string;
      readonly payload_json: string;
    }>`
        SELECT rowid AS row_id, turn_item_id, thread_id, run_id, updated_at, payload_json
        FROM orchestration_v2_projection_turn_items
        WHERE rowid > ${afterRowId}
          AND (
            type = 'thread_created'
            OR (type = 'dynamic_tool' AND status = 'completed'
              AND (instr(payload_json, 't3_thread_') > 0))
          )
        ORDER BY rowid
        LIMIT ${BACKFILL_PAGE_ROWS}
      `.pipe(NodeSqliteClient.readOnly);
    if (rows.length === 0) break;
    yield* sql.withTransaction(
      Effect.forEach(
        rows,
        (row) => {
          const payload = parsePayload(row.payload_json);
          if (payload === null) return Effect.void;
          return replaceSource(sql, {
            itemId: turnItemId(row.turn_item_id),
            recordedThreadId: row.thread_id,
            runId: row.run_id,
            at: row.updated_at,
            references: turnItemReferences(here, { ...payload, threadId: row.thread_id }),
          });
        },
        { discard: true },
      ),
    );
    afterRowId = rows[rows.length - 1]?.row_id ?? Number.MAX_SAFE_INTEGER;
  }
});

/**
 * Reads the history again into a fresh table; events after `throughSequence` are applied
 * afterwards. Until the last step commits the table is not ready, and `run` starts over.
 */
export const rebuild = Effect.fn("ThreadReferenceIndex.rebuild")(function* (
  sql: SqlClient.SqlClient,
  here: EnvironmentId,
  throughSequence: number,
) {
  yield* ensureSchema(sql);
  yield* writeState(sql, STATE_READY, 0);
  // Dropped rather than emptied, so a table an older version created gets the current columns.
  yield* sql`DROP TABLE IF EXISTS fork_thread_references`;
  yield* ensureSchema(sql);
  yield* backfill(sql, here);
  yield* sql.withTransaction(
    Effect.all(
      [
        writeState(sql, STATE_VERSION, EXTRACTION_VERSION),
        writeState(sql, STATE_SEQUENCE, throughSequence),
        writeState(sql, STATE_READY, 1),
      ],
      { discard: true },
    ),
  );
});

/** The T3 thread tools whose calls name another thread; other tool updates are never read. */
const REFERENCE_TOOLS = new Set([
  "t3_thread_launch",
  "t3_thread_send",
  "t3_thread_read",
  "t3_thread_wait",
]);

/**
 * Records what one live event says; other events name no thread. Only an item that can name one
 * is written, so streaming output and unrelated tools cost no write. A finished message that names
 * no thread is skipped too: messages do not lose their links after they finish.
 */
export const applyEvent = (
  sql: SqlClient.SqlClient,
  here: EnvironmentId,
  event: OrchestrationV2DomainEvent,
) => {
  if (event.type === "message.updated") {
    const message = event.payload;
    if (message.streaming) return Effect.void;
    const references = messageReferences(here, message);
    if (references.length === 0) return Effect.void;
    return sql.withTransaction(
      replaceSource(sql, {
        itemId: messageItemId(message.id),
        recordedThreadId: message.threadId,
        runId: message.runId,
        at: DateTime.formatIso(message.updatedAt),
        references,
      }),
    );
  }
  if (event.type === "turn-item.updated") {
    const item = event.payload;
    const relevant =
      item.type === "thread_created" ||
      (item.type === "dynamic_tool" &&
        item.status === "completed" &&
        REFERENCE_TOOLS.has(resolveT3McpToolId(item.toolName) ?? ""));
    if (!relevant) return Effect.void;
    return sql.withTransaction(
      replaceSource(sql, {
        itemId: turnItemId(item.id),
        recordedThreadId: item.threadId,
        runId: item.runId,
        at: DateTime.formatIso(item.updatedAt),
        references: turnItemReferences(here, item),
      }),
    );
  }
  return Effect.void;
};

/**
 * Builds the table when it is missing, outdated, behind pruned events or left unfinished by an
 * interrupted rebuild, then keeps it current. Exported for tests.
 */
export const run = Effect.fn("ThreadReferenceIndex.run")(function* (
  sql: SqlClient.SqlClient,
  here: EnvironmentId,
  eventSink: EventSink.EventSinkV2Shape,
) {
  yield* ensureSchema(sql);
  const version = yield* readState(sql, STATE_VERSION);
  const saved = yield* readState(sql, STATE_SEQUENCE);
  const ready = yield* readState(sql, STATE_READY);
  const prunedThrough = yield* sql<{ readonly last_sequence: number }>`
      SELECT last_sequence FROM orchestration_v2_projection_metadata
      WHERE projection_name = ${EVENT_LOG_PRUNED_THROUGH}
    `.pipe(Effect.map((rows) => rows[0]?.last_sequence ?? 0));
  let sequence: number;
  if (
    version !== EXTRACTION_VERSION ||
    ready !== 1 ||
    saved === undefined ||
    saved < prunedThrough
  ) {
    sequence = yield* eventSink.latestSequence();
    yield* rebuild(sql, here, sequence);
  } else {
    sequence = saved;
  }
  let unsaved = 0;
  yield* Stream.runForEach(eventSink.stream({ afterSequence: sequence }), (stored) =>
    Effect.gen(function* () {
      yield* applyEvent(sql, here, stored.event);
      unsaved += 1;
      if (unsaved >= SEQUENCE_SAVE_EVERY) {
        unsaved = 0;
        yield* writeState(sql, STATE_SEQUENCE, stored.sequence);
      }
    }),
  );
});

export const start = Effect.fn("ThreadReferenceIndex.start")(function* () {
  const sql = yield* SqlClient.SqlClient;
  const eventSink = yield* EventSink.EventSinkV2;
  const here = yield* (yield* ServerEnvironment.ServerEnvironment).getEnvironmentId;
  // References are an aid, so a failure is logged and retried instead of stopping the server.
  yield* forkParked(
    run(sql, here, eventSink).pipe(
      Effect.tapCause((cause) => Effect.logWarning("thread reference index stopped", cause)),
      // oxlint-disable-next-line t3code/no-unbounded-retry -- This scoped index service must recover even after long storage outages; shutdown interrupts it.
      Effect.retry(Schedule.spaced(Duration.minutes(1))),
      Effect.ignore,
    ),
  );
});

const EMPTY: ThreadReferences = { items: [], indexing: false };

const publicKind = (kind: StoredReferenceKind): ThreadReferenceKind =>
  kind === "sent" ? "message" : kind;

/**
 * The references this environment recorded to and from `target`, from threads that still exist
 * here and runs no rewind discarded. A send both sides recorded counts once: the larger of the two
 * counts is kept.
 */
export const query = Effect.fn("ThreadReferenceIndex.query")(function* (
  sql: SqlClient.SqlClient,
  target: ScopedThreadRef,
) {
  const exists = yield* sql<{ readonly name: string }>`
      SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'fork_thread_references'
    `.pipe(NodeSqliteClient.readOnly);
  if (exists.length === 0) return { ...EMPTY, indexing: true };
  const ready = yield* sql<{ readonly value: number }>`
      SELECT value FROM fork_thread_reference_state WHERE key = ${STATE_READY}
    `.pipe(NodeSqliteClient.readOnly);
  const rows = yield* sql<ReferenceRow>`
      SELECT
        refs.source_environment_id, refs.source_thread_id,
        refs.target_environment_id, refs.target_thread_id,
        refs.kind, count(*) AS count, max(refs.at) AS last_at
      FROM fork_thread_references AS refs
      JOIN orchestration_v2_projection_threads AS threads
        ON threads.thread_id = refs.recorded_thread_id AND threads.deleted_at IS NULL
      WHERE ((refs.target_environment_id = ${target.environmentId}
          AND refs.target_thread_id = ${target.threadId})
        OR (refs.source_environment_id = ${target.environmentId}
          AND refs.source_thread_id = ${target.threadId}))
        -- A rewind keeps a run's messages and items but hides them; the same rule applies here.
        AND NOT EXISTS (
          SELECT 1 FROM orchestration_v2_projection_runs AS run
          WHERE run.run_id = refs.run_id AND run.status = 'rolled_back'
        )
      GROUP BY 1, 2, 3, 4, 5
    `.pipe(NodeSqliteClient.readOnly);
  return {
    items: summarizeReferenceRows(target, rows),
    indexing: ready[0]?.value !== 1,
  } satisfies ThreadReferences;
});

function summarizeReferenceRows(
  target: ScopedThreadRef,
  rows: ReadonlyArray<ReferenceRow>,
): ReadonlyArray<ThreadReference> {
  const byOther = new Map<
    string,
    {
      environmentId: string;
      threadId: string;
      direction: "incoming" | "outgoing";
      counts: Map<ThreadReferenceKind, number>;
      lastAt: string;
    }
  >();
  for (const row of rows) {
    const outgoing =
      row.source_environment_id === target.environmentId &&
      row.source_thread_id === target.threadId;
    const environmentId = outgoing ? row.target_environment_id : row.source_environment_id;
    const threadId = outgoing ? row.target_thread_id : row.source_thread_id;
    if (environmentId === target.environmentId && threadId === target.threadId) continue;
    const direction = outgoing ? "outgoing" : "incoming";
    const key = `${direction}\u001f${environmentId}\u001f${threadId}`;
    const entry = byOther.get(key) ?? {
      environmentId,
      threadId,
      direction,
      counts: new Map<ThreadReferenceKind, number>(),
      lastAt: row.last_at,
    };
    const kind = publicKind(row.kind);
    entry.counts.set(kind, Math.max(entry.counts.get(kind) ?? 0, row.count));
    if (row.last_at > entry.lastAt) entry.lastAt = row.last_at;
    byOther.set(key, entry);
  }
  return [...byOther.values()]
    .map(
      (entry) =>
        ({
          environmentId: EnvironmentId.make(entry.environmentId),
          threadId: ThreadId.make(entry.threadId),
          direction: entry.direction,
          kinds: [...entry.counts].map(([kind, count]) => ({ kind, count })),
          lastAt: entry.lastAt,
        }) satisfies ThreadReference,
    )
    .sort((left, right) => (left.lastAt < right.lastAt ? 1 : left.lastAt > right.lastAt ? -1 : 0));
}
