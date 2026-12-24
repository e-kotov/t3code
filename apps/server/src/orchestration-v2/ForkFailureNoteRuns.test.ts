import { assert, it } from "@effect/vitest";
import { MessageId, ProviderThreadId, RunAttemptId, RunId } from "@t3tools/contracts/baseSchemas";
import type { OrchestrationV2Run } from "@t3tools/contracts/orchestrationV2";
import * as DateTime from "effect/DateTime";
import { failureNoteRuns } from "./ForkFailureNoteRuns.ts";
import { previousTurnInterruptedOnFailure } from "./RestartBackgroundNote.ts";

it("carries a server-failure note past compaction, but not past a normal turn or user Stop", () => {
  const providerThreadId = ProviderThreadId.make("provider-thread:failure-note");
  const started = (ordinal: number, status: OrchestrationV2Run["status"]) =>
    ({
      id: RunId.make(`run:${ordinal}`),
      userMessageId: MessageId.make(`message:${ordinal}`),
      activeAttemptId: RunAttemptId.make(`attempt:${ordinal}`),
      providerThreadId,
      ordinal,
      startedAt: DateTime.makeUnsafe(ordinal * 1000),
      completedAt: DateTime.makeUnsafe(ordinal * 1000 + 500),
      status,
    }) as OrchestrationV2Run;
  const failed = started(1, "failed");
  const compact = started(2, "completed");
  const next = started(3, "starting");
  const reportsFailure = (runs: ReadonlyArray<OrchestrationV2Run>, slashIds: ReadonlySet<string>) =>
    previousTurnInterruptedOnFailure({
      run: next,
      runs: failureNoteRuns(runs, slashIds),
      providerTurns: [{ runAttemptId: failed.activeAttemptId!, ordinal: 1, status: "interrupted" }],
    });
  const slash = new Set([compact.userMessageId]);
  assert.isTrue(reportsFailure([failed, compact, next], slash));
  assert.isFalse(reportsFailure([failed, compact, next], new Set()));
  assert.isFalse(reportsFailure([failed, started(2, "interrupted"), next], slash));
  assert.isFalse(reportsFailure([started(1, "interrupted"), compact, next], slash));
});
