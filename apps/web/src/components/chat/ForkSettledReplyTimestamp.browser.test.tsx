import { EnvironmentId, ThreadId, type OrchestrationV2ProjectedTurnItem } from "@t3tools/contracts";
import { describe, expect, it, vi } from "vite-plus/test";

import { render } from "../../../test/render";
import { ForkSettledReplyTimestamp } from "./ForkInProgressReplyTimestamp";
import { TimelineRowCtx, type TimelineRowSharedState } from "./timelineRowContext";

vi.mock(import("../../state/threads"), async (original) => {
  const actual = await original();
  const { Atom } = await import("effect/reactivity");
  const DateTime = await import("effect/DateTime");
  const at = (seconds: number) => DateTime.makeUnsafe(1_750_000_000_000 + seconds * 1000);
  const runs = [
    {
      id: "run",
      status: "completed",
      userMessageId: "user",
      activeAttemptId: "attempt",
      startedAt: at(0),
      completedAt: at(42),
    },
  ];
  const attempts = [
    {
      id: "attempt",
      runId: "run",
      rootNodeId: "root",
      attemptOrdinal: 1,
      providerTurnId: "turn",
      status: "completed",
    },
  ];
  const providerTurns = [
    {
      id: "turn",
      runAttemptId: "attempt",
      nodeId: "root",
      status: "completed",
      startedAt: at(0),
      completedAt: at(42),
      turnTokenUsage: {
        usageScope: "main_agent",
        usageStatus: "complete",
        outputTokens: 2580,
        hasSubagents: false,
      },
    },
  ];
  const turnItems = [
    { type: "user_message", ordinal: 1, messageId: "user", runId: "run" },
    {
      type: "command_execution",
      ordinal: 2,
      runId: "run",
      providerTurnId: "turn",
      startedAt: at(5),
      completedAt: at(17),
      status: "completed",
    },
  ];
  const projection = Atom.make({ projection: { runs, attempts, providerTurns, turnItems } });
  const history = Atom.make({});
  const visible = Atom.make([]);
  return {
    ...actual,
    environmentThreadDetails: {
      ...actual.environmentThreadDetails,
      quietThreadAtom: (() =>
        projection) as unknown as typeof actual.environmentThreadDetails.quietThreadAtom,
      historyAtom: (() => history) as unknown as typeof actual.environmentThreadDetails.historyAtom,
      visibleTurnItemsAtom: (() =>
        visible) as unknown as typeof actual.environmentThreadDetails.visibleTurnItemsAtom,
    },
  };
});

const threadRef = {
  environmentId: EnvironmentId.make("environment"),
  threadId: ThreadId.make("thread"),
};
const projectedItem = {
  sourceThreadId: threadRef.threadId,
  visibility: "local",
  item: {
    type: "assistant_message",
    status: "completed",
    runId: "run",
    text: "Done.",
    streaming: false,
  },
} as unknown as OrchestrationV2ProjectedTurnItem;

const context = { threadRef, timestampFormat: "24-hour" } as TimelineRowSharedState;
const display = (item: OrchestrationV2ProjectedTurnItem | undefined) => (
  <TimelineRowCtx value={context}>
    <ForkSettledReplyTimestamp updatedAt="2026-12-23T23:02:00.000Z" projectedItem={item} />
  </TimelineRowCtx>
);

describe("settled reply footer", () => {
  it("adds the duration and estimated speed next to the unchanged timestamp only for the local reply", async () => {
    await using screen = await render(display(undefined), { router: false });
    const timestamp = screen.container.textContent;
    expect(timestamp).toBeTruthy();
    await screen.rerender(display(projectedItem));
    expect(screen.container.textContent).toBe(`${timestamp} · 42s · ≈86 tok/s`);
    await screen.rerender(display({ ...projectedItem, visibility: "inherited" }));
    expect(screen.container.textContent).toBe(timestamp);
  });
});
