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

const writePlannerStep = (
  dbPath: string,
  index: number,
  options?: { readonly type?: number; readonly status?: number; readonly withToolCall?: boolean },
) =>
  Effect.sync(() => {
    const body = options?.withToolCall
      ? Buffer.concat([
          protoField(1, Buffer.from("Running tool.")),
          protoField(7, protoField(1, Buffer.from("call_1"))),
        ])
      : protoField(1, Buffer.from("Final reply."));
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
        protoField(20, body),
      );
    } finally {
      db.close();
    }
  });

describe("isAntigravityOneShotScheduleTool", () => {
  it.each([
    {
      name: "one-shot DurationSeconds timer with Run schedule title",
      title: "Run schedule",
      rawInput: { DurationSeconds: 360, Prompt: "Check status." },
      expected: true,
    },
    {
      name: "one-shot DurationSeconds timer with Running schedule title",
      title: "Running schedule",
      rawInput: { DurationSeconds: 60, Prompt: "Check status.", TimerCondition: "any" },
      expected: true,
    },
    {
      name: "recurring cron schedule",
      title: "Run schedule",
      rawInput: { CronExpression: "*/5 * * * *", Prompt: "Poll status." },
      expected: false,
    },
    {
      name: "daemon schedule",
      title: "Run schedule",
      rawInput: { DurationSeconds: 60, IsDaemon: true, Prompt: "Stay alive." },
      expected: false,
    },
    {
      name: "schedule with non-positive duration",
      title: "Run schedule",
      rawInput: { DurationSeconds: 0, Prompt: "Zero." },
      expected: false,
    },
    {
      name: "schedule missing rawInput",
      title: "Run schedule",
      rawInput: undefined,
      expected: false,
    },
    {
      name: "non-schedule command",
      title: "Ran command",
      rawInput: { DurationSeconds: 60, CommandLine: "sleep 60" },
      expected: false,
    },
  ])("classifies $name", ({ title, rawInput, expected }) => {
    const tool = parseNormalizedTool({
      sessionUpdate: "tool_call",
      toolCallId: "call_sched",
      status: "in_progress",
      kind: "other",
      title,
      ...(rawInput === undefined ? {} : { rawInput }),
    });
    assert.equal(isAntigravityOneShotScheduleTool(tool), expected);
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
});
