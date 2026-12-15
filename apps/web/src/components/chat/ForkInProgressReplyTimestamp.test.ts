import { describe, expect, it } from "vite-plus/test";

import { deriveMessagesTimelineRows } from "./MessagesTimeline.logic";

const message = (id: string, role: "user" | "assistant", second: number, streaming = false) => ({
  id: `${id}-entry`,
  kind: "message" as const,
  createdAt: `2026-01-01T00:00:${String(second).padStart(2, "0")}Z`,
  message: {
    id: id as never,
    role,
    text: `${id} text`,
    runId: "turn-1" as never,
    createdAt: `2026-01-01T00:00:${String(second).padStart(2, "0")}Z`,
    updatedAt: `2026-01-01T00:00:${String(second + 1).padStart(2, "0")}Z`,
    streaming,
  },
});

const runningCommand = {
  id: "command-entry",
  kind: "work" as const,
  createdAt: "2026-01-01T00:00:20Z",
  entry: {
    id: "command",
    createdAt: "2026-01-01T00:00:20Z",
    runId: "turn-1" as never,
    label: "Run schedule",
    tone: "tool" as const,
    toolLifecycleStatus: "inProgress" as const,
  },
};

function rowsFor(
  timelineEntries: Parameters<typeof deriveMessagesTimelineRows>[0]["timelineEntries"],
  running: boolean,
) {
  return deriveMessagesTimelineRows({
    timelineEntries,
    latestRun: {
      runId: "turn-1" as never,
      status: running ? "running" : "completed",
      startedAt: "2026-01-01T00:00:00Z",
      completedAt: running ? null : "2026-01-01T00:00:30Z",
    },
    isWorking: running,
    activeTurnStartedAt: running ? "2026-01-01T00:00:00Z" : null,
    turnDiffSummaries: [],
    supportsConversationRollback: false,
  });
}

const row = (rows: ReturnType<typeof rowsFor>, id: string) =>
  rows.find((candidate) => candidate.id === `${id}-entry`);

describe("fork in-progress reply timestamp", () => {
  it("marks only the latest reply of a running response, including while it streams", () => {
    for (const streaming of [false, true]) {
      const rows = rowsFor(
        [
          message("user", "user", 0),
          message("earlier", "assistant", 5),
          message("latest", "assistant", 10, streaming),
        ],
        true,
      );
      expect(row(rows, "latest")).toMatchObject({
        showAssistantMeta: false,
        showInProgressReplyTimestamp: true,
      });
      expect(row(rows, "earlier")).toMatchObject({ showInProgressReplyTimestamp: false });
      expect(row(rows, "user")).toMatchObject({ showInProgressReplyTimestamp: false });
    }
  });

  it("keeps the latest reply marked while a later tool or scheduled wait is still running", () => {
    const rows = rowsFor(
      [message("user", "user", 0), message("latest", "assistant", 10), runningCommand],
      true,
    );
    expect(row(rows, "latest")).toMatchObject({
      showAssistantMeta: false,
      showInProgressReplyTimestamp: true,
    });
  });

  it("hands the timestamp back to the normal footer once the response settles", () => {
    const rows = rowsFor([message("user", "user", 0), message("latest", "assistant", 10)], false);
    expect(row(rows, "latest")).toMatchObject({
      showAssistantMeta: true,
      showInProgressReplyTimestamp: false,
    });
  });
});
