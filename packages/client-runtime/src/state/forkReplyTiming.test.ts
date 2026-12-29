import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { OrchestrationV2ProjectedTurnItem } from "@t3tools/contracts/orchestrationV2";
import { ProviderDriverKind } from "@t3tools/contracts/providerInstance";
import * as DateTime from "effect/DateTime";
import * as Atom from "effect/reactivity/Atom";
import * as AtomRegistry from "effect/reactivity/AtomRegistry";
import { mSource } from "gt-i18n";
import { describe, expect, it } from "vite-plus/test";

import {
  createForkReplyTimingAtoms,
  deriveForkReplyTiming,
  formatForkReplyTiming,
  forkReplyTimingDescription,
} from "./forkReplyTiming.ts";
import type { EnvironmentThreadStructure } from "./models.ts";
import type { ThreadHistoryMeta } from "./threadHistoryMerge.ts";

type Records = Parameters<typeof deriveForkReplyTiming>[0];
const time = (second: number) => DateTime.makeUnsafe(1_750_000_000_000 + second * 1000);
const run = {
  id: "run",
  userMessageId: "user",
  status: "completed",
  activeAttemptId: "attempt",
  startedAt: time(0),
  completedAt: time(42),
} as Records["run"];
const attempt = {
  id: "attempt",
  attemptOrdinal: 1,
  runId: "run",
  rootNodeId: "root",
  providerThreadId: "provider-thread",
  providerTurnId: "turn",
  status: "completed",
} as Records["attempts"][number];
const turn = {
  id: "turn",
  runAttemptId: "attempt",
  providerThreadId: "provider-thread",
  nodeId: "root",
  startedAt: time(0),
  completedAt: time(42),
  status: "completed",
  turnTokenUsage: {
    usageScope: "main_agent",
    usageStatus: "complete",
    hasSubagents: false,
    inputTokens: 2000,
    outputTokens: 2580,
  },
} as Records["turns"][number];
const item = (type: string, ordinal: number, start: number, end: number) =>
  ({
    type,
    ordinal,
    runId: "run",
    providerTurnId: "turn",
    startedAt: time(start),
    completedAt: time(end),
    status: "completed",
  }) as Records["items"][number];
const user = { ...item("user_message", 1, 0, 0), messageId: "user" } as Records["items"][number];
const records: Records = {
  run,
  attempts: [attempt],
  turns: [turn],
  items: [user, item("command_execution", 2, 5, 15), item("dynamic_tool", 3, 10, 17)],
};
const noHistory = {};

describe("fork reply timing", () => {
  it("uses the complete main-agent output count, subtracting overlapping tool time only once", () => {
    const timing = deriveForkReplyTiming(records, noHistory);
    expect(timing).toEqual({ durationMs: 42_000, basis: "estimated", rate: 86 });
    expect(formatForkReplyTiming(timing, mSource)).toBe(" · 42s · ≈86 tok/s");
    expect(forkReplyTimingDescription(timing, mSource)).toContain("excluding recorded tool");
  });

  // ProviderTurnStartService starts a run attempt with a null forward pointer;
  // RunExecutionService finalizes that same attempt. Each adapter emits the reverse link.
  it.each(["pi", "codex", "claudeAgent", "antigravity"] as const)(
    "counts complete %s usage through the attempt's reverse link",
    (driver) => {
      const completed = {
        ...turn,
        nativeTurnRef: {
          driver: ProviderDriverKind.make(driver),
          nativeId: "native-turn",
          strength: "strong",
        },
      } satisfies Records["turns"][number];
      const timing = deriveForkReplyTiming(
        {
          ...records,
          attempts: [{ ...attempt, providerTurnId: null }],
          turns: [completed],
        },
        noHistory,
      );
      expect(timing).toEqual({ durationMs: 42_000, basis: "estimated", rate: 86 });
      expect(formatForkReplyTiming(timing, mSource)).toBe(" · 42s · ≈86 tok/s");
    },
  );

  it("does not count missing, duplicate, partial, unrelated or ambiguous root-turn records", () => {
    const nullPointer = { ...attempt, providerTurnId: null };
    const { turnTokenUsage: _usage, ...noUsage } = turn;
    const fixtures = [
      { attempts: [nullPointer], turns: [] },
      { attempts: [nullPointer], turns: [turn, turn] },
      {
        attempts: [nullPointer],
        turns: [{ ...turn, runAttemptId: null }],
      },
      {
        attempts: [nullPointer],
        turns: [{ ...turn, nodeId: "child" as typeof turn.nodeId }],
      },
      {
        attempts: [nullPointer],
        turns: [{ ...turn, providerThreadId: "other" as typeof turn.providerThreadId }],
      },
      {
        attempts: [nullPointer],
        turns: [
          { ...turn, turnTokenUsage: { ...turn.turnTokenUsage!, usageStatus: "partial" as const } },
        ],
      },
      {
        attempts: [nullPointer],
        turns: [noUsage],
      },
      {
        attempts: [{ ...attempt, providerTurnId: "missing" as typeof turn.id }],
        turns: [turn],
      },
      {
        attempts: [nullPointer],
        turns: [{ ...turn }, { ...turn, id: "overlap" as typeof turn.id }],
      },
    ];
    for (const fixture of fixtures) {
      expect(deriveForkReplyTiming({ ...records, ...fixture }, noHistory)).toEqual({
        durationMs: 42_000,
        basis: null,
        rate: null,
      });
    }
  });

  it("shows elapsed time only for a partial or unavailable usage ledger", () => {
    const partial = {
      ...turn,
      turnTokenUsage: { ...turn.turnTokenUsage!, usageStatus: "partial" as const },
    };
    expect(deriveForkReplyTiming({ ...records, turns: [partial] }, noHistory)).toEqual({
      durationMs: 42_000,
      basis: null,
      rate: null,
    });
    const contextOnly = {
      ...turn,
      tokenUsage: { usedTokens: 9000, outputTokens: 2580, updatedAt: "" },
    };
    const { turnTokenUsage: _usage, ...context } = contextOnly;
    expect(deriveForkReplyTiming({ ...records, turns: [context] }, noHistory)?.rate).toBeNull();
    expect(deriveForkReplyTiming({ ...records, attempts: [] }, noHistory)?.rate).toBeNull();
    expect(deriveForkReplyTiming({ ...records, turns: [] }, noHistory)?.rate).toBeNull();
  });

  it("labels the wall-clock rate when tool time cannot be estimated", () => {
    const missingEnd = { ...item("dynamic_tool", 2, 5, 10), completedAt: null };
    const deferred = { ...user, deferredWork: { cursor: "cursor", itemCount: 1, lastOrdinal: 2 } };
    for (const items of [
      [missingEnd],
      [user, missingEnd],
      [deferred],
      [user, item("command_execution", 2, 0, 42)],
    ]) {
      const timing = deriveForkReplyTiming({ ...records, items }, noHistory);
      expect(timing).toEqual({ durationMs: 42_000, basis: "overall", rate: 61 });
      expect(formatForkReplyTiming(timing, mSource)).toBe(" · 42s · 61 tok/s overall");
    }
    const gap = { seamItemId: "seam", ordinal: 3, runId: "run", afterOrdinal: 1, cursor: "page" };
    expect(deriveForkReplyTiming(records, { gaps: [gap] })?.basis).toBe("overall");
  });

  it("counts multiple nonoverlapping root provider turns, not detached child output", () => {
    const first = { ...turn, completedAt: time(20) };
    const second = { ...turn, id: "second" as typeof turn.id, startedAt: time(20) };
    const child = { ...turn, nodeId: "subagent" as typeof turn.nodeId };
    expect(
      deriveForkReplyTiming({ ...records, turns: [first, second, child] }, noHistory)?.rate,
    ).toBe(172);
    expect(
      deriveForkReplyTiming(
        {
          ...records,
          attempts: [{ ...attempt, providerTurnId: null }],
          turns: [first, second, child],
        },
        noHistory,
      )?.rate,
    ).toBe(172);
    expect(
      deriveForkReplyTiming(
        { ...records, turns: [first, { ...second, startedAt: time(19) }] },
        noHistory,
      )?.rate,
    ).toBeNull();
    expect(
      deriveForkReplyTiming({ ...records, attempts: [{ ...attempt, status: "failed" }] }, noHistory)
        ?.rate,
    ).toBeNull();
  });

  it("rejects unsettled, cancelled and invalid run times", () => {
    for (const status of ["running", "cancelled", "interrupted"] as const) {
      expect(deriveForkReplyTiming({ ...records, run: { ...run, status } }, noHistory)).toBeNull();
    }
    expect(
      deriveForkReplyTiming({ ...records, run: { ...run, completedAt: time(0) } }, noHistory),
    ).toBeNull();
    expect(
      deriveForkReplyTiming({ ...records, run: { ...run, completedAt: time(-1) } }, noHistory),
    ).toBeNull();
  });
});

describe("settled reply timing atoms", () => {
  it("looks up the exact local run, ignores async, inherited and missing records, and retains equal results", () => {
    const ref = {
      environmentId: EnvironmentId.make("environment"),
      threadId: ThreadId.make("thread"),
    };
    const projection = {
      runs: [run],
      attempts: [attempt],
      providerTurns: [turn],
      turnItems: records.items,
    };
    const source = Atom.make({
      projection,
      environmentId: ref.environmentId,
    } as unknown as EnvironmentThreadStructure | null);
    const history = Atom.make({} as ThreadHistoryMeta);
    const getAtom = createForkReplyTimingAtoms(
      () => source,
      () => history,
    );
    const row = {
      visibility: "local",
      sourceThreadId: ref.threadId,
      item: {
        type: "assistant_message",
        status: "completed",
        runId: run.id,
        text: "Done.",
        streaming: false,
      },
    } as OrchestrationV2ProjectedTurnItem;
    const registry = AtomRegistry.make();
    const seen: Array<unknown> = [];
    const picked = getAtom(ref, row);
    const unsubscribe = registry.subscribe(picked, (value) => seen.push(value), {
      immediate: true,
    });
    expect(registry.get(picked)?.rate).toBe(86);
    expect(registry.get(getAtom(ref, { ...row, visibility: "inherited" }))).toBeNull();
    expect(
      registry.get(
        getAtom(ref, { ...row, item: { ...row.item, delivery: "async" } } as typeof row),
      ),
    ).toBeNull();
    expect(
      registry.get(getAtom(ref, { ...row, item: { ...row.item, text: "" } } as typeof row)),
    ).toEqual({ durationMs: 42_000, basis: null, rate: null });
    expect(registry.get(getAtom(ref, undefined))).toBeNull();
    registry.set(source, {
      projection: { ...projection },
      environmentId: ref.environmentId,
    } as unknown as EnvironmentThreadStructure);
    expect(seen).toHaveLength(1);
    registry.set(source, null);
    expect(seen).toHaveLength(2);
    expect(seen[1]).toBeNull();
    unsubscribe();
  });
});
