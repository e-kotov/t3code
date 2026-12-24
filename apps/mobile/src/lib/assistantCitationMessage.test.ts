import type { AssistantCitation } from "@t3tools/contracts/assistantCitations";
import { EnvironmentId, MessageId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { describe, expect, it } from "vite-plus/test";
import {
  assistantCitationSourceReadiness,
  assistantCitationSourceStep,
} from "./assistantCitationMessage";

const citation: AssistantCitation = {
  version: 1,
  environmentId: EnvironmentId.make("environment"),
  threadId: ThreadId.make("thread"),
  messageId: MessageId.make("assistant"),
  text: "Selected assistant words",
  comment: "Please explain this",
  start: 0,
  end: 24,
  prefix: "",
  suffix: "",
};

describe("citation source navigation", () => {
  const ready = {
    presentation: { kind: "ready" } as const,
    synchronization: { kind: "ready" } as const,
    foldRunId: () => "run",
    completedPages: new Set<string>(),
  };
  const source = {
    id: "source-row",
    type: "message",
    message: { id: "assistant", role: "assistant", runId: "run" },
  };

  it("waits for source content before deciding a response was removed", () => {
    const input = { ...ready, citation, feed: [], visible: [], requestedPages: new Set<string>() };
    expect(assistantCitationSourceStep({ ...input, presentation: { kind: "loading" } })).toEqual({
      kind: "wait",
    });
    expect(
      assistantCitationSourceStep({
        ...input,
        presentation: {
          kind: "unavailable",
          title: "Offline",
          detail: "Reconnect to load this thread.",
        },
      }),
    ).toEqual({ kind: "unavailable", reason: "Reconnect to load this thread." });
    expect(assistantCitationSourceStep({ ...input, feed: [source], visible: [source] })).toEqual({
      kind: "scroll",
      index: 0,
      rowId: "source-row",
    });
  });

  it("scrolls to proposed plan quotes and opens their run fold when hidden", () => {
    const plan = {
      id: "proposal-row",
      type: "activity-group",
      activities: [{ projectedItem: { item: { type: "proposed_plan", id: "plan" } } }],
    };
    const planCitation = { ...citation, messageId: MessageId.make("plan") };
    const input = {
      ...ready,
      citation: planCitation,
      feed: [plan],
      requestedPages: new Set<string>(),
    };
    expect(assistantCitationSourceStep({ ...input, visible: [plan] })).toEqual({
      kind: "scroll",
      index: 0,
      rowId: "proposal-row",
    });
    expect(assistantCitationSourceStep({ ...input, visible: [] })).toEqual({
      kind: "expand",
      runId: "run",
    });
  });

  it("uses the fold owner for runless and resumed source responses", () => {
    for (const runId of [null, "resumed-run"]) {
      const hidden = { ...source, message: { ...source.message, runId } };
      expect(
        assistantCitationSourceStep({
          ...ready,
          citation,
          feed: [hidden],
          visible: [],
          requestedPages: new Set(),
          foldRunId: () => "original-fold",
        }),
      ).toEqual({ kind: "expand", runId: "original-fold" });
    }
  });

  it("waits for a cached source to synchronize before declaring a response missing", () => {
    const input = { ...ready, citation, feed: [], visible: [], requestedPages: new Set<string>() };
    for (const status of ["cached", "synchronizing"]) {
      expect(
        assistantCitationSourceStep({
          ...input,
          synchronization: assistantCitationSourceReadiness(status, "connected", null),
        }),
      ).toEqual({ kind: "wait" });
    }
    const offline = assistantCitationSourceReadiness("cached", "disconnected", null);
    expect(assistantCitationSourceStep({ ...input, synchronization: offline })).toEqual({
      kind: "unavailable",
      reason: "Reconnect this environment to load the cited response.",
    });
    expect(
      assistantCitationSourceStep({
        ...input,
        synchronization: offline,
        feed: [source],
        visible: [source],
      }),
    ).toEqual({ kind: "scroll", index: 0, rowId: "source-row" });
    expect(
      assistantCitationSourceStep({
        ...input,
        synchronization: assistantCitationSourceReadiness("live", "connected", null),
        feed: [source],
        visible: [source],
      }),
    ).toEqual({ kind: "scroll", index: 0, rowId: "source-row" });
  });

  it("waits for an asynchronous history command to finish before failing an unchanged cursor", () => {
    const input = {
      ...ready,
      citation,
      feed: [],
      visible: [],
      requestedPages: new Set(["initial"]),
      history: { hasMoreHistory: true, loading: false, error: null },
    };
    expect(assistantCitationSourceStep(input)).toEqual({ kind: "wait" });
    expect(
      assistantCitationSourceStep({ ...input, completedPages: new Set(["initial"]) }).kind,
    ).toBe("unavailable");
  });

  it("loads a missing citation from a gap after reaching the start of the thread", () => {
    const input = {
      ...ready,
      citation,
      feed: [],
      visible: [],
      requestedPages: new Set<string>(),
      history: { hasMoreHistory: false, loading: false, error: null, cursor: "gap-1" },
    };
    expect(assistantCitationSourceStep(input)).toEqual({ kind: "load", page: "gap-1" });
    expect(assistantCitationSourceStep({ ...input, feed: [source], visible: [source] })).toEqual({
      kind: "scroll",
      index: 0,
      rowId: "source-row",
    });
  });

  it("locates the original response by message identity rather than a repeated quote", () => {
    const other = { ...source, id: "other-row", message: { ...source.message, id: "other" } };
    expect(
      assistantCitationSourceStep({
        ...ready,
        citation,
        feed: [other, source],
        visible: [other, source],
        requestedPages: new Set(),
      }),
    ).toEqual({ kind: "scroll", index: 1, rowId: "source-row" });
  });

  it("expands a folded source turn before scrolling", () => {
    expect(
      assistantCitationSourceStep({
        ...ready,
        citation,
        feed: [source],
        visible: [],
        requestedPages: new Set(),
      }),
    ).toEqual({ kind: "expand", runId: "run" });
  });

  it("loads history once per boundary and waits for an in-flight page", () => {
    const input = {
      ...ready,
      citation,
      feed: [],
      visible: [],
      requestedPages: new Set<string>(),
      history: { hasMoreHistory: true, loading: false, error: null },
    };
    expect(assistantCitationSourceStep(input)).toEqual({ kind: "load", page: "initial" });
    expect(
      assistantCitationSourceStep({ ...input, history: { ...input.history, loading: true } }),
    ).toEqual({ kind: "wait" });
    expect(
      assistantCitationSourceStep({ ...input, requestedPages: new Set(["initial"]) }).kind,
    ).toBe("wait");
  });

  it("bounds history requests and reports deleted or non-assistant source messages", () => {
    const input = { ...ready, citation, feed: [], visible: [], requestedPages: new Set<string>() };
    expect(assistantCitationSourceStep(input).kind).toBe("unavailable");
    expect(
      assistantCitationSourceStep({
        ...ready,
        ...input,
        requestedPages: new Set(Array.from({ length: 20 }, (_, index) => String(index))),
        history: { hasMoreHistory: true, loading: false, error: null },
      }).kind,
    ).toBe("unavailable");
    expect(
      assistantCitationSourceStep({
        ...ready,
        ...input,
        feed: [{ ...source, message: { ...source.message, role: "user" } }],
      }).kind,
    ).toBe("unavailable");
  });

  it("keeps loading when the history cursor advances without a new visible top row", () => {
    expect(
      assistantCitationSourceStep({
        ...ready,
        citation,
        feed: [],
        visible: [],
        history: { hasMoreHistory: true, loading: false, error: null, cursor: "page-2" },
        requestedPages: new Set(["page-1"]),
      }),
    ).toEqual({ kind: "load", page: "page-2" });
  });
});
