// oxlint-disable effecttsgo/node-builtin-import -- node:sqlite reads the native session log.
import * as NodeSqlite from "node:sqlite";

import type { AcpToolCallState } from "@t3tools/provider-acp/server/runtimeModel";
import * as Effect from "effect/Effect";
import * as Predicate from "effect/Predicate";

import { antigravityPlannerStepHasToolCalls } from "./AntigravityChildWork.ts";
import { antigravityManagedPath, antigravityProfileRoot } from "./AntigravityProfilePaths.ts";

const ANTIGRAVITY_SCHEDULE_TITLES = new Set(["Run schedule", "Running schedule"]);
const PLANNER_RESPONSE_STEP_TYPE = 15;
const DONE_STEP_STATUS = 3;
const MAX_PLANNER_PAYLOAD_BYTES = 1024 * 1024;
const NATIVE_SESSION_ID = /^[\w-]+$/;
const conversationSegments = ["antigravity-acp", "conversations"] as const;

/**
 * Returns the timer duration in milliseconds for a native one-shot `schedule(DurationSeconds)`
 * call, or `undefined` for recurring, daemon, MCP, or non-schedule tools.
 */
export function antigravityOneShotScheduleDurationMillis(
  toolCall: AcpToolCallState,
): number | undefined {
  if (toolCall.title === undefined || !ANTIGRAVITY_SCHEDULE_TITLES.has(toolCall.title)) {
    return undefined;
  }
  const meta = toolCall.data.meta ?? toolCall.data._meta;
  if (Predicate.isObject(meta) && meta.is_mcp_tool_call === true) {
    return undefined;
  }
  const input = toolCall.data.rawInput;
  if (!Predicate.isObject(input)) return undefined;
  if (input.IsDaemon === true) return undefined;
  if (typeof input.CronExpression === "string" && input.CronExpression.trim() !== "") {
    return undefined;
  }
  if (
    typeof input.DurationSeconds !== "number" ||
    !Number.isFinite(input.DurationSeconds) ||
    input.DurationSeconds <= 0
  ) {
    return undefined;
  }
  return Math.round(input.DurationSeconds * 1000);
}

export function isAntigravityOneShotScheduleTool(toolCall: AcpToolCallState): boolean {
  return antigravityOneShotScheduleDurationMillis(toolCall) !== undefined;
}

function readLatestStepFinalReplySync(file: string): boolean {
  const database = new NodeSqlite.DatabaseSync(file, { readOnly: true });
  try {
    database.exec("PRAGMA busy_timeout = 100");
    const hasSteps =
      database
        .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'steps'")
        .get() !== undefined;
    if (!hasSteps) return false;
    const columns = new Set(
      database
        .prepare("SELECT name FROM pragma_table_info('steps')")
        .all()
        .flatMap((column) => (typeof column.name === "string" ? [column.name] : [])),
    );
    const hasStatus = columns.has("status");
    const hasFormat = columns.has("step_format");
    const row = database
      .prepare(
        `SELECT idx, step_type AS type, ${hasStatus ? "status" : "NULL"} AS status,
           ${hasFormat ? "step_format" : "NULL"} AS format
         FROM steps ORDER BY idx DESC LIMIT 1`,
      )
      .get();
    if (typeof row?.type !== "number" || typeof row.idx !== "number") return false;
    if (row.type !== PLANNER_RESPONSE_STEP_TYPE || row.status !== DONE_STEP_STATUS) {
      return false;
    }
    if (hasFormat && row.format !== 0) return false;
    const full = database
      .prepare(
        "SELECT step_payload AS payload FROM steps WHERE idx = ? AND length(step_payload) <= ?",
      )
      .get(row.idx, MAX_PLANNER_PAYLOAD_BYTES);
    return (
      full?.payload instanceof Uint8Array &&
      antigravityPlannerStepHasToolCalls(full.payload) === false
    );
  } finally {
    database.close();
  }
}

/**
 * Checks whether the session's latest native step is a finished planner reply with no tool calls.
 * Continuation turns have no prompt baseline, so this reads the head of `steps` directly.
 */
export const readAntigravityLatestStepIsFinalReply = Effect.fn(
  "forkAntigravityDetach.readLatestStepIsFinalReply",
)(function* (profileDirectory: string, sessionId: string): Effect.fn.Return<boolean> {
  if (!NATIVE_SESSION_ID.test(sessionId)) return false;
  const databasePath = yield* Effect.tryPromise({
    try: async () => {
      const root = await antigravityProfileRoot(profileDirectory);
      if (root === undefined) return undefined;
      if ((await antigravityManagedPath(root, conversationSegments, "directory")) === undefined) {
        return undefined;
      }
      const database = await antigravityManagedPath(
        root,
        [...conversationSegments, `${sessionId}.db`],
        "file",
      );
      return database?.path;
    },
    catch: () => undefined,
  }).pipe(Effect.orElseSucceed(() => undefined));
  if (databasePath === undefined) return false;
  return yield* Effect.try({
    try: () => readLatestStepFinalReplySync(databasePath),
    catch: () => false,
  }).pipe(Effect.orElseSucceed(() => false));
});
