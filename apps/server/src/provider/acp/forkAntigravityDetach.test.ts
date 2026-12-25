// oxlint-disable effecttsgo/node-builtin-import -- Tests create temporary sqlite step logs.
import * as NodeSqlite from "node:sqlite";

import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, describe, it } from "@effect/vitest";
import { parseSessionUpdateEvent } from "@t3tools/provider-acp/server/runtimeModel";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import type * as EffectAcpSchema from "effect-acp/compat";

import { normalizeAntigravityToolCall } from "./AntigravityProtocol.ts";
import {
  antigravityOneShotScheduleDurationMillis,
  isAntigravityOneShotScheduleTool,
  readAntigravityLatestStepIsFinalReply,
} from "./forkAntigravityDetach.ts";

const SESSION_ID = "mock-session-1";

const parseNormalizedTool = (update: EffectAcpSchema.SessionNotification["update"]) => {
  const event = parseSessionUpdateEvent({ sessionId: SESSION_ID, update }).events.find(
    (candidate) => candidate._tag === "ToolCallUpdated",
  );
  if (event === undefined) throw new Error("Expected ToolCallUpdated event");
  return normalizeAntigravityToolCall(event.toolCall);
};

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

const protoField = (fieldNumber: number, body: Uint8Array) =>
  Buffer.concat([varint((fieldNumber << 3) | 2), varint(body.length), body]);

const plannerPayload = (withToolCall: boolean) =>
  protoField(
    20,
    withToolCall
      ? Buffer.concat([
          protoField(1, Buffer.from("Running tool.")),
          protoField(7, protoField(1, Buffer.from("call_1"))),
        ])
      : protoField(1, Buffer.from("Final reply.")),
  );

const writePlannerStep = (
  dbPath: string,
  index: number,
  options?: { readonly type?: number; readonly status?: number; readonly withToolCall?: boolean },
) =>
  Effect.sync(() => {
    const db = new NodeSqlite.DatabaseSync(dbPath);
    try {
      db.exec(
        "CREATE TABLE IF NOT EXISTS steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, step_format INTEGER, step_payload BLOB)",
      );
      db.prepare("INSERT INTO steps VALUES (?, ?, ?, ?, ?)").run(
        index,
        options?.type ?? 15,
        options?.status ?? 3,
        0,
        plannerPayload(options?.withToolCall === true),
      );
    } finally {
      db.close();
    }
  });

describe("antigravityOneShotScheduleDurationMillis", () => {
  it.each([
    {
      name: "one-shot DurationSeconds timer with Run schedule title",
      title: "Run schedule",
      rawInput: { DurationSeconds: 360, Prompt: "Check status." },
      meta: undefined,
      expectedMs: 360_000,
    },
    {
      name: "one-shot DurationSeconds timer with Running schedule title",
      title: "Running schedule",
      rawInput: { DurationSeconds: 60, Prompt: "Check status.", TimerCondition: "any" },
      meta: undefined,
      expectedMs: 60_000,
    },
    {
      name: "recurring cron schedule",
      title: "Run schedule",
      rawInput: { CronExpression: "*/5 * * * *", Prompt: "Poll status." },
      meta: undefined,
      expectedMs: undefined,
    },
    {
      name: "daemon schedule",
      title: "Run schedule",
      rawInput: { DurationSeconds: 60, IsDaemon: true, Prompt: "Stay alive." },
      meta: undefined,
      expectedMs: undefined,
    },
    {
      name: "MCP tool sharing the schedule title",
      title: "Run schedule",
      rawInput: { DurationSeconds: 60, Prompt: "External MCP." },
      meta: { is_mcp_tool_call: true },
      expectedMs: undefined,
    },
    {
      name: "schedule with non-positive duration",
      title: "Run schedule",
      rawInput: { DurationSeconds: 0, Prompt: "Zero." },
      meta: undefined,
      expectedMs: undefined,
    },
    {
      name: "schedule missing rawInput",
      title: "Run schedule",
      rawInput: undefined,
      meta: undefined,
      expectedMs: undefined,
    },
    {
      name: "non-schedule command",
      title: "Ran command",
      rawInput: { DurationSeconds: 60, CommandLine: "sleep 60" },
      meta: undefined,
      expectedMs: undefined,
    },
  ])("classifies $name", ({ title, rawInput, meta, expectedMs }) => {
    const tool = parseNormalizedTool({
      sessionUpdate: "tool_call",
      toolCallId: "call_sched",
      status: "in_progress",
      kind: "other",
      title,
      ...(rawInput === undefined ? {} : { rawInput }),
      ...(meta === undefined ? {} : { _meta: meta }),
    });
    assert.equal(antigravityOneShotScheduleDurationMillis(tool), expectedMs);
    assert.equal(isAntigravityOneShotScheduleTool(tool), expectedMs !== undefined);
  });
});

describe("readAntigravityLatestStepIsFinalReply", () => {
  it.effect("returns true only when the head step is a DONE planner reply without tool calls", () =>
    Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const dir = yield* fileSystem.makeTempDirectoryScoped({ prefix: "t3-agy-detach-" });
      const conversationsDir = path.join(dir, "antigravity-acp", "conversations");
      yield* fileSystem.makeDirectory(conversationsDir, { recursive: true });
      const dbPath = path.join(conversationsDir, `${SESSION_ID}.db`);

      assert.isFalse(yield* readAntigravityLatestStepIsFinalReply(dir, SESSION_ID));
      assert.isFalse(yield* readAntigravityLatestStepIsFinalReply(dir, "../escape"));

      yield* writePlannerStep(dbPath, 0, { withToolCall: true });
      assert.isFalse(yield* readAntigravityLatestStepIsFinalReply(dir, SESSION_ID));

      yield* writePlannerStep(dbPath, 1, { status: 2 });
      assert.isFalse(yield* readAntigravityLatestStepIsFinalReply(dir, SESSION_ID));

      yield* writePlannerStep(dbPath, 2, { status: 3 });
      assert.isTrue(yield* readAntigravityLatestStepIsFinalReply(dir, SESSION_ID));

      yield* writePlannerStep(dbPath, 3, { type: 14, status: 3 });
      assert.isFalse(yield* readAntigravityLatestStepIsFinalReply(dir, SESSION_ID));
    }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect("still rejects planner steps with tool calls when step_format column is absent", () =>
    Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const dir = yield* fileSystem.makeTempDirectoryScoped({ prefix: "t3-agy-detach-noformat-" });
      const conversationsDir = path.join(dir, "antigravity-acp", "conversations");
      yield* fileSystem.makeDirectory(conversationsDir, { recursive: true });
      const dbPath = path.join(conversationsDir, `${SESSION_ID}.db`);

      yield* Effect.sync(() => {
        const db = new NodeSqlite.DatabaseSync(dbPath);
        try {
          db.exec(
            "CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, step_payload BLOB)",
          );
          db.prepare("INSERT INTO steps VALUES (?, ?, ?, ?)").run(0, 15, 3, plannerPayload(true));
        } finally {
          db.close();
        }
      });
      assert.isFalse(yield* readAntigravityLatestStepIsFinalReply(dir, SESSION_ID));

      yield* Effect.sync(() => {
        const db = new NodeSqlite.DatabaseSync(dbPath);
        try {
          db.prepare("INSERT INTO steps VALUES (?, ?, ?, ?)").run(1, 15, 3, plannerPayload(false));
        } finally {
          db.close();
        }
      });
      assert.isTrue(yield* readAntigravityLatestStepIsFinalReply(dir, SESSION_ID));
    }).pipe(Effect.provide(NodeServices.layer)),
  );
});
