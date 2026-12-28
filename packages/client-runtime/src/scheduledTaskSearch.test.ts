import { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { describe, expect, it } from "vite-plus/test";

import { createScheduledTaskSearch, threadScheduledTaskView } from "./scheduledTaskSearch.ts";

const laptop = EnvironmentId.make("laptop");
const server = EnvironmentId.make("server");
const operations = ProjectId.make("operations");
const reporting = ProjectId.make("reporting");
const projects = [
  { environmentId: laptop, id: operations, title: "Operations" },
  { environmentId: laptop, id: reporting, title: "Financial Reports" },
  { environmentId: server, id: reporting, title: "Storage" },
];
const tasks = [
  { title: "Weekly REPORT", prompt: "Summarize open issues.", projectId: operations },
  { title: "Collect metrics", prompt: "Check storage usage.", projectId: reporting },
  {
    title: "Morning digest",
    prompt: "Check the build report for failures.",
    projectId: operations,
  },
];

describe("createScheduledTaskSearch", () => {
  it("matches titles and local project names case-insensitively with prompts off", () => {
    const search = createScheduledTaskSearch("  RePoRt  ", false, projects);
    expect(search.filter(tasks, laptop)).toEqual([tasks[0], tasks[1]]);
    expect(search.filter(tasks, server)).toEqual([tasks[0]]);
    expect(search.projectTitle(laptop, reporting)).toBe("Financial Reports");
    expect(search.projectTitle(server, reporting)).toBe("Storage");
    const accented = [
      { title: "Egor’s report", prompt: "", projectId: reporting },
      { title: "Inbox", prompt: "", projectId: operations },
    ];
    const cafeProjects = [{ environmentId: laptop, id: operations, title: "Café ops" }];
    const cafe = createScheduledTaskSearch("cafe", false, cafeProjects);
    expect(cafe.filter(accented, laptop)).toEqual([accented[1]]);
    const apostrophe = createScheduledTaskSearch("egor's", false, []);
    expect(apostrophe.filter(accented, laptop)).toEqual([accented[0]]);
  });

  it("adds prompt matches in list order when enabled", () => {
    expect(createScheduledTaskSearch("report", true, projects).filter(tasks, laptop)).toEqual(
      tasks,
    );
    expect(createScheduledTaskSearch("deploy", true, projects).filter(tasks, laptop)).toEqual([]);
  });

  it("restores the full list when the search is cleared", () => {
    const search = createScheduledTaskSearch("  ", true, projects);
    expect(search.active).toBe(false);
    expect(search.filter(tasks, laptop)).toBe(tasks);
  });
});

describe("threadScheduledTaskView", () => {
  const threadId = ThreadId.make("thread");
  const otherThreadId = ThreadId.make("other");
  const target = { environmentId: laptop, threadId };
  const entries = [
    { threadId, threadMode: "continue" as const },
    { threadId, threadMode: "fresh_session" as const },
    { threadId },
    { threadId, threadMode: "new_thread" as const },
    { threadId: null },
    { threadId: otherThreadId },
  ];
  const base = {
    target,
    sourceEnvironmentId: laptop,
    connected: true,
    canRead: true,
    denied: false,
    failed: false,
    tasks: entries,
  };
  it("includes only tasks still bound to the exact thread", () => {
    expect(threadScheduledTaskView(base)).toEqual({ status: "ready", tasks: entries.slice(0, 3) });
    expect(threadScheduledTaskView({ ...base, tasks: [] })).toEqual({ status: "empty", tasks: [] });
  });
  it("hides every task when disconnected, denied, failed, unready or wrong environment", () => {
    expect(threadScheduledTaskView({ ...base, connected: false })).toEqual({
      status: "offline",
      tasks: [],
    });
    expect(threadScheduledTaskView({ ...base, denied: true })).toEqual({
      status: "denied",
      tasks: [],
    });
    expect(threadScheduledTaskView({ ...base, canRead: false })).toEqual({
      status: "loading",
      tasks: [],
    });
    expect(threadScheduledTaskView({ ...base, sourceEnvironmentId: server })).toEqual({
      status: "loading",
      tasks: [],
    });
    expect(threadScheduledTaskView({ ...base, failed: true })).toEqual({
      status: "error",
      tasks: [],
    });
    expect(threadScheduledTaskView({ ...base, tasks: null })).toEqual({
      status: "loading",
      tasks: [],
    });
  });
});
