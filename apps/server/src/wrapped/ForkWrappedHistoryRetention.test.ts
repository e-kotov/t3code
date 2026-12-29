import { assert, describe, it } from "@effect/vitest";
import * as NodeSqliteClient from "@t3tools/shared/nodeSqliteClient";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as SqlClient from "effect/sql/SqlClient";

import * as ProviderRegistry from "../provider/ProviderRegistry.ts";
import * as ServerSettings from "../serverSettings.ts";
import { createOverrideRateTable } from "../usage/usagePricing.ts";
import { readWrappedActiveSessionIds } from "../usage/forkWrappedActiveSessions.ts";
import * as WrappedService from "./WrappedService.ts";

const dependencies = Layer.mergeAll(
  NodeSqliteClient.layer({ filename: ":memory:" }),
  ProviderRegistry.layerEmpty,
  ServerSettings.layerTest(),
);

const layer = Layer.effect(
  WrappedService.WrappedService,
  WrappedService.make(
    Effect.succeed(
      createOverrideRateTable({
        "gpt-6-sol": { inputCostPerMillionTokens: 1, outputCostPerMillionTokens: 2 },
      }),
    ),
  ),
).pipe(Layer.provideMerge(dependencies));

describe("Wrapped history retention", () => {
  it.effect("excludes every contribution of deleted threads from subsequent reads", () =>
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      const wrapped = yield* WrappedService.WrappedService;
      yield* sql`CREATE TABLE orchestration_v2_projection_threads (
        thread_id TEXT PRIMARY KEY, payload_json TEXT, default_provider TEXT, deleted_at TEXT)`;
      yield* sql`CREATE TABLE orchestration_v2_projection_messages (
        message_id TEXT, thread_id TEXT, created_at TEXT, payload_json TEXT, run_id TEXT, role TEXT)`;
      yield* sql`CREATE TABLE orchestration_v2_projection_runs (
        run_id TEXT, provider TEXT, payload_json TEXT)`;
      yield* sql`CREATE TABLE orchestration_v2_projection_provider_turns (
        thread_id TEXT, started_at TEXT, completed_at TEXT, payload_json TEXT, provider_thread_id TEXT)`;
      yield* sql`CREATE TABLE orchestration_v2_projection_provider_threads (
        provider_thread_id TEXT, provider TEXT, driver TEXT, thread_id TEXT, payload_json TEXT)`;
      yield* sql`CREATE TABLE orchestration_v2_projection_run_attempts (thread_id TEXT, payload_json TEXT)`;
      yield* sql`CREATE TABLE orchestration_v2_projection_subagents (
        thread_id TEXT, completed_at TEXT, run_id TEXT, driver TEXT, payload_json TEXT, origin TEXT)`;

      const date = "2026-12-01T10:00:00.000Z";
      const end = "2026-12-01T10:01:00.000Z";
      const modelSelection = { model: "gpt-6-sol" };
      for (const id of ["keep", "remove"]) {
        yield* sql`INSERT INTO orchestration_v2_projection_threads VALUES (
          ${id}, ${JSON.stringify({ modelSelection, settledAt: end })}, 'codex', NULL)`;
        yield* sql`INSERT INTO orchestration_v2_projection_runs VALUES (
          ${id}, 'codex', ${JSON.stringify({ modelSelection })})`;
        yield* sql`INSERT INTO orchestration_v2_projection_messages VALUES (
          ${id}, ${id}, ${date}, ${JSON.stringify({ createdBy: "user", text: "test" })}, ${id}, 'user')`;
        yield* sql`INSERT INTO orchestration_v2_projection_provider_turns VALUES (
          ${id}, ${date}, ${end}, ${JSON.stringify({
            turnTokenUsage: {
              usageStatus: "complete",
              models: ["gpt-6-sol"],
              inputTokens: 1_000_000,
              outputTokens: 1_000_000,
            },
          })}, ${id})`;
        yield* sql`INSERT INTO orchestration_v2_projection_provider_threads VALUES (
          ${id}, 'codex', 'codex', ${id}, ${JSON.stringify({ nativeThreadRef: { nativeId: id } })})`;
        yield* sql`INSERT INTO orchestration_v2_projection_run_attempts VALUES (
          ${id}, ${JSON.stringify({ nativeThreadId: id + "-prior" })})`;
        yield* sql`INSERT INTO orchestration_v2_projection_subagents VALUES (
          ${id}, ${end}, ${id}, 'codex', ${JSON.stringify({ model: "gpt-6-sol" })}, 'app_owned')`;
      }

      const before = yield* wrapped.read();
      assert.equal(before.threads.length, 2);
      assert.equal(before.prompts.length, 2);
      assert.equal(before.settled.length, 2);
      assert.equal(before.turns.length, 2);
      assert.equal(before.tasks.length, 2);
      assert.equal(before.spend?.items.length, 2);
      assert.equal((yield* readWrappedActiveSessionIds(sql)).length, 4);

      // Leave child rows in place to test the read-side exclusion, irrespective of cleanup order.
      yield* sql`UPDATE orchestration_v2_projection_threads SET deleted_at = ${end} WHERE thread_id = 'remove'`;
      const after = yield* wrapped.read();
      assert.deepEqual(after.threads, ["keep"]);
      assert.equal(after.prompts.length, 1);
      assert.equal(after.settled.length, 1);
      assert.equal(after.turns.length, 1);
      assert.equal(after.tasks.length, 1);
      assert.equal(after.spend?.items.length, 1);
      assert.equal(after.spend?.byDay?.length, 1);
      assert.deepEqual(
        (yield* readWrappedActiveSessionIds(sql)).map(({ sessionId }) => sessionId).sort(),
        ["keep", "keep-prior"],
      );

      const cases = [
        { text: "/src/a.ts", untyped: false },
        { text: "/README.md", untyped: false },
        { text: "/context all", untyped: true },
        { text: "/help", untyped: true },
        { text: " \t\n/help", untyped: true },
        { text: "\u00a0\ufeff/src/a.ts", untyped: false },
        { text: "/" + "a".repeat(300) + "/file", untyped: false },
        { text: "/" + "a".repeat(300), untyped: true },
        { text: "/foo\0bar", untyped: false },
        { text: "/foo \0bar", untyped: true },
        { text: "/help", attachments: [{ type: "file" }], untyped: true },
        { text: "synthetic-prompt-private-sentinel", untyped: false },
        { text: "/x/path", creationSource: "server", untyped: true },
        { text: "/x/path", asyncAnswer: true, untyped: true },
        { text: "/x/path", scheduledTaskId: "scheduled", untyped: false },
      ] as const;
      for (const [index, fixture] of cases.entries()) {
        const id = "asyncAnswer" in fixture ? `async-answer:${index}` : `prompt:${index}`;
        const at = `2026-12-01T10:02:${String(index).padStart(2, "0")}.000Z`;
        yield* sql`INSERT INTO orchestration_v2_projection_messages VALUES (
          ${id}, 'keep', ${at}, ${JSON.stringify({ createdBy: "user", ...fixture })}, 'keep', 'user')`;
      }
      const classified = yield* wrapped.read();
      assert.deepEqual(
        classified.prompts.slice(1).map((prompt) => prompt.untyped === 1),
        cases
          .filter((fixture) => !("scheduledTaskId" in fixture))
          .map((fixture) => fixture.untyped),
      );
      assert.notInclude(JSON.stringify(classified), "synthetic-prompt-private-sentinel");
    }).pipe(Effect.provide(layer)),
  );
});
