import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { describe, expect, it } from "vite-plus/test";
import {
  countWorkingThreads,
  filterWorkingThreads,
  orderWorkingSections,
  workingSidebarFilterActive,
} from "./workingSidebarView.ts";

const running = {
  latestRun: null,
  hasPendingApprovals: false,
  hasPendingUserInput: false,
  hasActionableProposedPlan: false,
  interactionMode: "default" as const,
  runtime: {
    status: "running" as const,
    activeRunId: null,
    providerInstanceId: ProviderInstanceId.make("codex"),
    providerName: null,
    lastError: null,
    updatedAt: "2026-11-13T12:00:00.000Z",
  },
};

describe("Working sidebar view", () => {
  it("keeps running and monitoring threads, but removes idle and actionable threads from a scoped list", () => {
    const threads = [
      { ...running, id: "run" },
      { ...running, id: "monitor", runtime: { ...running.runtime, status: "idle" as const } },
      { ...running, id: "idle", runtime: null },
      { ...running, id: "approval", hasPendingApprovals: true },
      { ...running, id: "question", hasPendingUserInput: true },
      { ...running, id: "child", pendingSubagentRequest: "approval" as const },
    ];
    expect(filterWorkingThreads(threads, true).map((thread) => thread.id)).toEqual([
      "run",
      "monitor",
    ]);
    expect(filterWorkingThreads(threads, false)).toBe(threads);
  });

  it("counts the Working-only list within the selected machine and project", () => {
    const local = EnvironmentId.make("local");
    const remote = EnvironmentId.make("remote");
    const working = (name: string, environmentId = local, projectId = "project") => {
      const id = ThreadId.make(name);
      return {
        ...running,
        id,
        environmentId,
        projectId,
        archivedAt: null,
        lineage: { rootThreadId: id, parentThreadId: null, relationshipToParent: null },
      };
    };
    const threads = [
      working("running"),
      { ...working("remote", remote), runtime: null, remoteWorking: true },
      working("other-project", local, "other"),
      { ...working("archived"), archivedAt: running.runtime.updatedAt },
      { ...working("waiting-for-approval"), hasPendingApprovals: true },
      { ...working("finished"), runtime: null },
    ];

    expect(countWorkingThreads(threads)).toBe(3);
    expect(countWorkingThreads(threads, { environmentId: local })).toBe(2);
    expect(countWorkingThreads(threads, { scopedProjectKeys: new Set(["local:project"]) })).toBe(1);
    expect(countWorkingThreads(threads, { scopedProjectKeys: new Set() })).toBe(0);
  });

  it("keeps the indicator active for an independent scope after Working is unchecked", () => {
    expect(workingSidebarFilterActive(true, false, false)).toBe(true);
    expect(workingSidebarFilterActive(false, true, false)).toBe(true);
    expect(workingSidebarFilterActive(false, false, true)).toBe(true);
    expect(workingSidebarFilterActive(false, false, false)).toBe(false);
  });

  it("moves the Working block without changing either block's internal sort", () => {
    const active = ["main-new", "main-old"];
    const working = ["run-new", "run-old"];
    expect(orderWorkingSections(active, working, false)).toEqual([...active, ...working]);
    expect(orderWorkingSections(active, working, true)).toEqual([...working, ...active]);
  });
});
