import type * as SqlClient from "effect/sql/SqlClient";

/** Count only the native sessions of extant T3 threads; independent provider totals are unchanged. */
export const readWrappedActiveSessionIds = (sql: SqlClient.SqlClient) =>
  sql<{ readonly sessionId: string }>`
    SELECT json_extract(provider.payload_json, '$.nativeThreadRef.nativeId') AS "sessionId"
    FROM orchestration_v2_projection_provider_threads AS provider
    JOIN orchestration_v2_projection_threads AS thread ON thread.thread_id = provider.thread_id
    WHERE thread.deleted_at IS NULL
      AND json_extract(provider.payload_json, '$.nativeThreadRef.nativeId') IS NOT NULL
      AND provider.thread_id NOT LIKE 'import:%'
      AND provider.thread_id NOT LIKE 'thread:import:%'
    UNION
    SELECT json_extract(provider.payload_json, '$.nativeConversationHeadRef.nativeId')
    FROM orchestration_v2_projection_provider_threads AS provider
    JOIN orchestration_v2_projection_threads AS thread ON thread.thread_id = provider.thread_id
    WHERE thread.deleted_at IS NULL
      AND json_extract(provider.payload_json, '$.nativeConversationHeadRef.nativeId') IS NOT NULL
      AND provider.thread_id NOT LIKE 'import:%'
      AND provider.thread_id NOT LIKE 'thread:import:%'
    UNION
    -- A thread that moved on to a new session only names the last one. Its attempts keep the rest.
    SELECT json_extract(attempt.payload_json, '$.nativeThreadId')
    FROM orchestration_v2_projection_run_attempts AS attempt
    JOIN orchestration_v2_projection_threads AS thread ON thread.thread_id = attempt.thread_id
    WHERE thread.deleted_at IS NULL
      AND json_extract(attempt.payload_json, '$.nativeThreadId') IS NOT NULL
  `;
