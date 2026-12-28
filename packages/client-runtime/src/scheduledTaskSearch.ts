import type { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { ScheduledTask } from "@t3tools/contracts/scheduledTask";
import { foldSearchQuery } from "@t3tools/shared/paletteSearch";
import * as Atom from "effect/reactivity/Atom";

import type { EnvironmentProject } from "./state/models.ts";

type SearchProject = Pick<EnvironmentProject, "environmentId" | "id" | "title">;

// Not kept alive, so the search clears once the scheduled tasks page unmounts.
export const scheduledTaskSearchInputAtom = Atom.make({ query: "", includePrompts: false });

/** One search per app, shared by the page's search box, lists and rows. */
export function makeScheduledTaskSearchAtom(projects: Atom.Atom<ReadonlyArray<SearchProject>>) {
  return Atom.make((get) => {
    const { query, includePrompts } = get(scheduledTaskSearchInputAtom);
    return createScheduledTaskSearch(query, includePrompts, get(projects));
  });
}

type SearchTask = Pick<ScheduledTask, "title" | "prompt" | "projectId">;

export function createScheduledTaskSearch(
  query: string,
  includePrompts: boolean,
  projects: ReadonlyArray<SearchProject>,
) {
  const needle = foldSearchQuery(query);
  const matches = (text: string) => foldSearchQuery(text).includes(needle);
  // Project ids repeat across machines, so titles are kept per environment.
  const projectTitles = new Map<EnvironmentId, Map<ProjectId, string>>();
  if (needle) {
    for (const project of projects) {
      let titles = projectTitles.get(project.environmentId);
      if (!titles) {
        titles = new Map();
        projectTitles.set(project.environmentId, titles);
      }
      titles.set(project.id, project.title);
    }
  }
  const projectTitle = (environmentId: EnvironmentId, projectId: ProjectId) =>
    projectTitles.get(environmentId)?.get(projectId);
  const matchesTask = (task: SearchTask, environmentId: EnvironmentId) => {
    if (!needle) return true;
    const project = projectTitle(environmentId, task.projectId);
    return (
      matches(task.title) ||
      (project !== undefined && matches(project)) ||
      (includePrompts && matches(task.prompt))
    );
  };

  return {
    active: needle.length > 0,
    includePrompts,
    matches: matchesTask,
    projectTitle,
    filter<T extends SearchTask>(tasks: readonly T[], environmentId: EnvironmentId): readonly T[] {
      return needle ? tasks.filter((task) => matchesTask(task, environmentId)) : tasks;
    },
  };
}

type ThreadTask = Pick<ScheduledTask, "threadId" | "threadMode">;
export function threadScheduledTaskView<T extends ThreadTask>(input: {
  readonly target: ScopedThreadRef;
  readonly sourceEnvironmentId: EnvironmentId;
  readonly connected: boolean;
  readonly canRead: boolean;
  readonly denied: boolean;
  readonly failed: boolean;
  readonly tasks: readonly T[] | null;
}): {
  readonly status: "offline" | "denied" | "loading" | "error" | "empty" | "ready";
  readonly tasks: readonly T[];
} {
  if (!input.connected) return { status: "offline", tasks: [] };
  if (input.denied) return { status: "denied", tasks: [] };
  if (!input.canRead || input.sourceEnvironmentId !== input.target.environmentId)
    return { status: "loading", tasks: [] };
  if (input.failed) return { status: "error", tasks: [] };
  if (input.tasks === null) return { status: "loading", tasks: [] };
  const tasks = input.tasks.filter(
    (task) => task.threadId === input.target.threadId && task.threadMode !== "new_thread",
  );
  return { status: tasks.length === 0 ? "empty" : "ready", tasks };
}
