import { RegistryContext } from "@effect/atom-react";
import { EMPTY_ENVIRONMENT_THREAD_STATE } from "@t3tools/client-runtime/state/threads";
import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type {
  OrchestrationV2ProjectedTurnItem,
  OrchestrationV2ThreadProjection,
} from "@t3tools/contracts/orchestrationV2";
import * as DateTime from "effect/DateTime";
import * as Option from "effect/Option";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Atom from "effect/reactivity/Atom";
import * as AtomRegistry from "effect/reactivity/AtomRegistry";
import { describe, expect, it } from "vite-plus/test";

import { render } from "../../../test/render";
import { environmentThreadStateAtom } from "../../state/threads";
import { ForkSettledReplyTime } from "./ForkInProgressReplyTimestamp";
import { TimelineRowCtx, type TimelineRowSharedState } from "./timelineRowContext";

const threadRef = {
  environmentId: EnvironmentId.make("environment"),
  threadId: ThreadId.make("thread"),
};
function createTestRegistry() {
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
      providerThreadId: "provider-thread",
      providerTurnId: null,
      status: "completed",
    },
  ];
  const providerTurns = [
    {
      id: "turn",
      runAttemptId: "attempt",
      providerThreadId: "provider-thread",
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
  const projection = {
    thread: { id: threadRef.threadId },
    runs,
    attempts,
    nodes: [],
    subagents: [],
    providerSessions: [],
    providerThreads: [],
    providerTurns,
    runtimeRequests: [],
    messages: [],
    plans: [],
    turnItems,
    checkpointScopes: [],
    checkpoints: [],
    contextHandoffs: [],
    contextTransfers: [],
    visibleTurnItems: [],
    updatedAt: at(42),
  } as unknown as OrchestrationV2ThreadProjection;
  const stateAtom = environmentThreadStateAtom(threadRef.environmentId, threadRef.threadId);
  const registry = AtomRegistry.make({
    initialValues: [
      Atom.initialValue(
        stateAtom,
        AsyncResult.success({
          ...EMPTY_ENVIRONMENT_THREAD_STATE,
          status: "live",
          data: Option.some(projection),
        }),
        // Seed the real thread state without opening a server stream in this test.
        { skipInitialRun: true },
      ),
    ],
  });
  registry.mount(stateAtom);
  return registry;
}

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
const display = (
  registry: AtomRegistry.AtomRegistry,
  item: OrchestrationV2ProjectedTurnItem | undefined,
) => (
  <RegistryContext value={registry}>
    <TimelineRowCtx value={context}>
      <ForkSettledReplyTime updatedAt="2026-12-23T23:02:00.000Z" projectedItem={item} />
    </TimelineRowCtx>
  </RegistryContext>
);

describe("settled reply footer", () => {
  it("adds the duration and estimated speed next to the unchanged timestamp only for the local reply", async () => {
    using stack = new DisposableStack();
    const registry = stack.adopt(createTestRegistry(), (registry) => registry.dispose());
    // The timestamp footer has no routing behavior.
    await using screen = await render(display(registry, undefined), { router: false });
    const timestamp = screen.container.textContent;
    expect(timestamp).toBeTruthy();
    await screen.rerender(display(registry, projectedItem));
    expect(screen.container.textContent).toBe(`${timestamp} · 42s · ≈86 tok/s`);
    await screen.rerender(display(registry, { ...projectedItem, visibility: "inherited" }));
    expect(screen.container.textContent).toBe(timestamp);
  });
});
