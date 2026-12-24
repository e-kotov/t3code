import { ThreadId } from "@t3tools/contracts/baseSchemas";
import { ModelSelection } from "@t3tools/contracts/modelSelection";
import {
  type OrchestrationV2CacheHud,
  OrchestrationV2ProviderTurnTokenUsage,
  type OrchestrationV2ThreadProjection,
} from "@t3tools/contracts/orchestrationV2";
import { ProviderDriverKind } from "@t3tools/contracts/providerInstance";
import { ThreadTokenUsageSnapshot } from "@t3tools/contracts/providerRuntime";
import {
  cacheHudTurnReports,
  deriveCacheHud,
  latestCompletedCompactionAt,
  reportFromContextUsage,
} from "@t3tools/shared/cacheHud";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import type * as SqlClient from "effect/sql/SqlClient";

const encodeIdList = Schema.encodeSync(Schema.fromJsonString(Schema.Array(Schema.String)));
const decodeDriver = Schema.decodeEffect(ProviderDriverKind);
const decodeModel = Schema.decodeEffect(Schema.fromJsonString(ModelSelection));
const decodeUsage = Schema.decodeEffect(
  Schema.fromJsonString(OrchestrationV2ProviderTurnTokenUsage),
);
const decodeContextUsage = Schema.decodeOption(Schema.fromJsonString(ThreadTokenUsageSnapshot));

// Fork-owned cache HUD reads mounted by ProjectionStore.ts. Only the active
// provider thread counts, which prevents stale clocks after forks/switches.

export function cacheHudFromProjection(
  projection: OrchestrationV2ThreadProjection,
): OrchestrationV2CacheHud | null {
  const provider = projection.providerThreads.find(
    (entry) => entry.id === projection.thread.activeProviderThreadId,
  );
  if (!provider) return null;
  const turnReports = cacheHudTurnReports(projection.providerTurns, provider.id);
  const reports =
    turnReports.length > 0
      ? turnReports
      : provider.contextUsage
        ? [reportFromContextUsage(provider.contextUsage, DateTime.formatIso(provider.updatedAt))]
        : [];
  return deriveCacheHud(
    provider.driver,
    reports,
    projection.thread.modelSelection,
    latestCompletedCompactionAt(projection, provider.id),
  );
}

// Only token metadata from a bounded recent window crosses into the shell.
export const cacheHudsForThreads = Effect.fn("cacheHudsForThreads")(function* (
  sql: SqlClient.SqlClient,
  threadIds: ReadonlyArray<ThreadId>,
) {
  const result = new Map<ThreadId, OrchestrationV2CacheHud | null>();
  if (threadIds.length === 0) return result;
  const rows = yield* sql<{
    thread_id: string;
    driver: string;
    model_json: string;
    usage_json: string | null;
    served_model: string | null;
    context_usage_json: string | null;
    provider_updated_at: string;
    compacted_at: string | null;
  }>`
      WITH active_threads AS (
        SELECT t.thread_id, p.provider_thread_id, p.driver,
          json_extract(t.payload_json, '$.modelSelection') AS model_json,
          json_extract(p.payload_json, '$.contextUsage') AS context_usage_json,
          p.updated_at AS provider_updated_at,
          (
            SELECT COALESCE(json_extract(c.payload_json, '$.completedAt'), c.updated_at)
            FROM orchestration_v2_projection_turn_items c
            LEFT JOIN orchestration_v2_projection_runs cr ON cr.run_id = c.run_id
            WHERE c.thread_id = t.thread_id
              AND c.type = 'compaction'
              AND c.status = 'completed'
              AND (c.provider_thread_id IS NULL OR c.provider_thread_id = p.provider_thread_id)
              AND COALESCE(cr.status, '') <> 'rolled_back'
            ORDER BY julianday(COALESCE(json_extract(c.payload_json, '$.completedAt'), c.updated_at)) DESC
            LIMIT 1
          ) AS compacted_at
        FROM orchestration_v2_projection_threads t
        JOIN orchestration_v2_projection_provider_threads p
          ON p.provider_thread_id = t.active_provider_thread_id
        WHERE t.thread_id IN (SELECT value FROM json_each(${encodeIdList(threadIds)}))
      )
      SELECT a.thread_id, a.driver, a.model_json,
        json_extract(u.payload_json, '$.tokenUsage') AS usage_json,
        json_extract(u.payload_json, '$.model') AS served_model,
        a.context_usage_json,
        a.provider_updated_at,
        a.compacted_at
      FROM active_threads a
      LEFT JOIN orchestration_v2_projection_provider_turns u ON u.provider_turn_id IN (
        SELECT recent.provider_turn_id
        FROM orchestration_v2_projection_provider_turns recent
        WHERE recent.provider_thread_id = a.provider_thread_id
          AND json_extract(recent.payload_json, '$.tokenUsage') IS NOT NULL
        ORDER BY recent.ordinal DESC LIMIT 64
      )
    `;
  const groups = new Map<string, (typeof rows)[number][]>();
  for (const row of rows) {
    const group = groups.get(row.thread_id) ?? [];
    group.push(row);
    groups.set(row.thread_id, group);
  }
  for (const [id, group] of groups) {
    const first = group[0]!;
    const driver = yield* decodeDriver(first.driver);
    const model = yield* decodeModel(first.model_json);
    const usageRows = group.flatMap(({ usage_json, served_model }) =>
      usage_json === null ? [] : [{ usage_json, servedModel: served_model ?? undefined }],
    );
    const contextUsage =
      first.context_usage_json === null
        ? Option.none()
        : decodeContextUsage(first.context_usage_json);
    const reports =
      usageRows.length > 0
        ? yield* Effect.forEach(usageRows, ({ usage_json, servedModel }) =>
            decodeUsage(usage_json).pipe(Effect.map((usage) => ({ ...usage, servedModel }))),
          )
        : Option.isSome(contextUsage)
          ? [reportFromContextUsage(contextUsage.value, first.provider_updated_at)]
          : [];
    result.set(ThreadId.make(id), deriveCacheHud(driver, reports, model, first.compacted_at));
  }
  return result;
});

export const withCacheHud =
  (cacheHuds: ReadonlyMap<ThreadId, OrchestrationV2CacheHud | null>) =>
  <Shell extends { readonly id: ThreadId }>(shell: Shell) => ({
    ...shell,
    cacheHud: cacheHuds.get(shell.id) ?? null,
  });
