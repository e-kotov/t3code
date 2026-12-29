import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type {
  OrchestrationV2ProjectedTurnItem,
  OrchestrationV2ProviderTurn,
  OrchestrationV2Run,
  OrchestrationV2RunAttempt,
} from "@t3tools/contracts/orchestrationV2";
import { formatDuration } from "@t3tools/shared/orchestrationTimingCopy";
import * as DateTime from "effect/DateTime";
import * as Atom from "effect/reactivity/Atom";
import { msg, type M } from "gt-i18n";

import { parseThreadKey, threadKey } from "./entities.ts";
import type {
  EnvironmentThreadStructure,
  ThreadStructure,
  ThreadStructureTurnItem,
} from "./models.ts";
import type { ThreadHistoryMeta } from "./threadHistoryMerge.ts";

export interface ForkReplyTiming {
  readonly durationMs: number;
  readonly rate: number | null;
  readonly basis: "estimated" | "overall" | null;
}

type Span = readonly [start: number, end: number];

const span = (start: DateTime.Utc | null, end: DateTime.Utc | null): Span | null => {
  if (!start || !end) return null;
  const from = DateTime.toEpochMillis(start);
  const to = DateTime.toEpochMillis(end);
  return Number.isFinite(from) && Number.isFinite(to) && to >= from ? [from, to] : null;
};

/** Count overlapping tool calls once. */
function unionDuration(intervals: ReadonlyArray<Span>): number {
  let total = 0;
  let end = -Infinity;
  for (const [start, stop] of [...intervals].sort((a, b) => a[0] - b[0])) {
    total += Math.max(0, stop - Math.max(start, end));
    end = Math.max(end, stop);
  }
  return total;
}

function isWait(item: ThreadStructureTurnItem): boolean {
  switch (item.type) {
    case "command_execution":
    case "file_change":
    case "file_search":
    case "web_search":
    case "dynamic_tool":
    case "approval_request":
    case "user_input_request":
    case "secret_request":
    case "link_request":
    case "feedback_request":
    case "handoff_request":
    case "subagent":
    case "compaction":
    case "handoff":
      return true;
    default:
      return false;
  }
}

interface RunRecords {
  readonly run: OrchestrationV2Run;
  readonly attempts: ReadonlyArray<OrchestrationV2RunAttempt>;
  readonly turns: ReadonlyArray<OrchestrationV2ProviderTurn>;
  readonly items: ReadonlyArray<ThreadStructureTurnItem>;
}

export function deriveForkReplyTiming(
  records: RunRecords,
  history: Pick<ThreadHistoryMeta, "gaps">,
): ForkReplyTiming | null {
  const { run, attempts, turns, items } = records;
  const wall = span(run.startedAt, run.completedAt);
  if (run.status !== "completed" || !wall || wall[1] <= wall[0]) return null;
  const durationMs = wall[1] - wall[0];
  const durationOnly: ForkReplyTiming = { durationMs, rate: null, basis: null };

  // Count complete, main-agent ledger usage only, not the context-window snapshot.
  // Missing attempts or a failed/retried attempt cannot supply an exact run total.
  if (!attempts.length || !turns.length) return durationOnly;
  const orderedAttempts = [...attempts].sort((a, b) => a.attemptOrdinal - b.attemptOrdinal);
  if (orderedAttempts.some((attempt, index) => attempt.attemptOrdinal !== index + 1))
    return durationOnly;
  if (run.activeAttemptId !== null && orderedAttempts.at(-1)?.id !== run.activeAttemptId)
    return durationOnly;
  const seen = new Set<string>();
  const windows = new Map<string, Span>();
  let outputTokens = 0;
  for (const attempt of attempts) {
    if (attempt.status !== "completed") return durationOnly;
    const owned = turns.filter(
      (turn) => turn.runAttemptId === attempt.id && turn.nodeId === attempt.rootNodeId,
    );
    // The attempt's optional forward pointer is not set by ordinary provider turns.
    // The reverse attempt ID and root node still identify all its turns.
    const pointer = attempt.providerTurnId;
    if (
      !owned.length ||
      (pointer !== null && !owned.some((turn) => turn.id === pointer)) ||
      owned.some((turn) => turn.providerThreadId !== attempt.providerThreadId)
    ) {
      return durationOnly;
    }
    for (const turn of owned) {
      const usage = turn.turnTokenUsage;
      const window = span(turn.startedAt, turn.completedAt);
      if (
        seen.has(turn.id) ||
        turn.status !== "completed" ||
        !usage ||
        usage.usageScope !== "main_agent" ||
        usage.usageStatus !== "complete" ||
        usage.localCommand ||
        !Number.isSafeInteger(usage.outputTokens) ||
        usage.outputTokens < 0 ||
        !window ||
        window[1] <= window[0] ||
        window[0] < wall[0] ||
        window[1] > wall[1]
      ) {
        return durationOnly;
      }
      seen.add(turn.id);
      windows.set(turn.id, window);
      outputTokens += usage.outputTokens;
    }
  }
  if (!Number.isSafeInteger(outputTokens) || outputTokens <= 0) return durationOnly;
  const providerMs = [...windows.values()].reduce((sum, [a, b]) => sum + b - a, 0);
  if (unionDuration([...windows.values()]) !== providerMs) return durationOnly;

  const overall: ForkReplyTiming = {
    durationMs,
    rate: Math.round((outputTokens * 1000) / durationMs),
    basis: "overall",
  };
  // A folded or paged-away tool interval is not zero time. If the run's beginning or
  // any intervening history is missing, display the honest wall-clock rate instead.
  const user = items.find(
    (item) => item.type === "user_message" && item.messageId === run.userMessageId,
  );
  let minOrdinal = Infinity;
  let maxOrdinal = -Infinity;
  for (const item of items) {
    minOrdinal = Math.min(minOrdinal, item.ordinal);
    maxOrdinal = Math.max(maxOrdinal, item.ordinal);
  }
  if (
    !user ||
    items.some((item) => item.deferredWork !== undefined) ||
    history.gaps?.some(
      (gap) => gap.runId === run.id || (gap.ordinal > minOrdinal && gap.afterOrdinal < maxOrdinal),
    ) ||
    turns.some((turn) => seen.has(turn.id) && turn.turnTokenUsage?.hasSubagents)
  ) {
    return overall;
  }

  const waits: Span[] = [];
  for (const item of items) {
    if (!isWait(item)) continue;
    const window = item.providerTurnId === null ? undefined : windows.get(item.providerTurnId);
    const interval = span(item.startedAt, item.completedAt);
    if (!window || !interval || interval[0] < window[0] || interval[1] > window[1]) {
      return overall;
    }
    waits.push(interval);
  }
  // The provider window includes prompt processing and thinking, not just emitted text.
  // A vanishing denominator cannot give a meaningful speed estimate.
  const netMs = providerMs - unionDuration(waits);
  if (netMs < 500) return overall;
  return { durationMs, rate: Math.round((outputTokens * 1000) / netMs), basis: "estimated" };
}

function groupRunRecords(projection: ThreadStructure): Map<string, RunRecords> {
  const groups = new Map<
    string,
    {
      run: OrchestrationV2Run;
      attempts: OrchestrationV2RunAttempt[];
      turns: OrchestrationV2ProviderTurn[];
      items: ThreadStructureTurnItem[];
    }
  >();
  const attemptGroups = new Map<string, NonNullable<ReturnType<typeof groups.get>>>();
  for (const run of projection.runs)
    groups.set(run.id, { run, attempts: [], turns: [], items: [] });
  for (const attempt of projection.attempts) {
    const group = groups.get(attempt.runId);
    if (group) {
      group.attempts.push(attempt);
      attemptGroups.set(attempt.id, group);
    }
  }
  for (const turn of projection.providerTurns) {
    if (turn.runAttemptId !== null) attemptGroups.get(turn.runAttemptId)?.turns.push(turn);
  }
  for (const item of projection.turnItems) {
    if (item.runId !== null) groups.get(item.runId)?.items.push(item);
  }
  return groups;
}

const noTiming = Atom.make<ForkReplyTiming | null>(null);

export function createForkReplyTimingAtoms(
  threadAtom: (ref: ScopedThreadRef) => Atom.Atom<EnvironmentThreadStructure | null>,
  historyAtom: (ref: ScopedThreadRef) => Atom.Atom<ThreadHistoryMeta>,
) {
  const grouped = Atom.family((key: string) => {
    const ref = parseThreadKey(key);
    return Atom.make((get) => {
      const projection = get(threadAtom(ref))?.projection;
      return projection ? groupRunRecords(projection) : null;
    }).pipe(Atom.setIdleTTL(0), Atom.withLabel(`fork-reply-timing-groups:${key}`));
  });
  const family = Atom.family((key: string) => {
    const separator = key.lastIndexOf("\u0000");
    const thread = key.slice(0, separator);
    const runId = key.slice(separator + 1);
    const ref = parseThreadKey(thread);
    return Atom.make((get) => {
      const records = get(grouped(thread))?.get(runId);
      return records ? deriveForkReplyTiming(records, get(historyAtom(ref))) : null;
    }).pipe(
      Atom.withEquality<ForkReplyTiming | null>(
        (a, b) => a?.durationMs === b?.durationMs && a?.rate === b?.rate && a?.basis === b?.basis,
      ),
      Atom.setIdleTTL(0),
      Atom.withLabel(`fork-reply-timing:${key}`),
    );
  });
  const durationOnlyFamily = Atom.family((key: string) =>
    Atom.make((get): ForkReplyTiming | null => {
      const timing = get(family(key));
      return timing ? { durationMs: timing.durationMs, rate: null, basis: null } : null;
    }).pipe(
      Atom.withEquality<ForkReplyTiming | null>((a, b) => a?.durationMs === b?.durationMs),
      Atom.setIdleTTL(0),
    ),
  );
  return (
    ref: ScopedThreadRef | null,
    projectedItem: OrchestrationV2ProjectedTurnItem | undefined,
  ) => {
    const item = projectedItem?.item;
    return ref &&
      projectedItem?.visibility === "local" &&
      projectedItem.sourceThreadId === ref.threadId &&
      item?.type === "assistant_message" &&
      item.status === "completed" &&
      !item.streaming &&
      item.delivery !== "async" &&
      item.runId !== null
      ? (item.text.trim().length > 0 || item.textOmitted === true ? family : durationOnlyFamily)(
          `${threadKey(ref)}\u0000${item.runId}`,
        )
      : noTiming;
  };
}

export function formatForkReplyTiming(timing: ForkReplyTiming | null, resolve: M) {
  if (!timing) return "";
  const duration = formatDuration(timing.durationMs, resolve);
  if (timing.rate === null) return ` · ${duration}`;
  const rate = timing.rate;
  const speed =
    timing.basis === "overall"
      ? resolve(msg`${{ rate }} tok/s overall`)
      : resolve(msg`≈${{ rate }} tok/s`);
  return ` · ${duration} · ${speed}`;
}

export function forkReplyTimingDescription(timing: ForkReplyTiming | null, resolve: M): string {
  if (!timing) return "";
  if (timing.basis === "estimated") {
    return resolve(
      msg(
        "Turn duration including tools. Estimated output tokens per second, excluding recorded tool and wait time; includes prompt processing and reasoning.",
      ),
    );
  }
  if (timing.basis === "overall") {
    return resolve(
      msg(
        "Turn duration including tools. Overall output tokens per second, including tool and wait time.",
      ),
    );
  }
  return resolve(msg("Total turn duration including tools."));
}
