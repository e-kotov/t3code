import { scopeThreadRef, scopedThreadKey } from "@t3tools/client-runtime/environment";
import { machineGroupThreadVisible } from "@t3tools/client-runtime/state/machine-group-collapse";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import {
  isSidebarMachineGrouping,
  isSidebarProjectGrouping,
  type SidebarConversationGrouping,
  type SidebarConversationSortOrder,
} from "@t3tools/contracts/settings";

import { sortSidebarConversations } from "@t3tools/client-runtime/state/thread-sort";
import type { SidebarListItem, SidebarSection } from "../Sidebar.logic";

export interface SidebarConversationView {
  readonly sortOrder: SidebarConversationSortOrder;
  readonly grouping: SidebarConversationGrouping;
  readonly machineOrder: readonly EnvironmentId[];
  readonly primaryEnvironmentId: EnvironmentId | null;
  readonly collapsedMachineGroups?: readonly string[];
  readonly collapsedProjectFolders?: readonly string[];
  readonly selectedThreadKey?: string | null;
}

/** What a machine-group or project-folder header marker carries; upstream markers leave it unset. */
export interface SidebarMarkerFields {
  readonly key?: string;
  readonly environmentId?: EnvironmentId;
  readonly projectId?: ProjectId;
  readonly projectKey?: string;
  readonly section?: SidebarSection;
  readonly groupPosition?: number;
  readonly groupCount?: number;
}

/** Apply the selected conversation order, preserving the default Active group order. */
export function withConversationSort(
  threads: readonly EnvironmentThreadShell[],
  view: Pick<SidebarConversationView, "sortOrder" | "grouping">,
  activeShelf = false,
): EnvironmentThreadShell[] {
  // Default Active order carries the named groups' stable positions and drag keys.
  // Project and machine buckets are still applied when rows are built.
  if (
    activeShelf &&
    view.sortOrder === "updated_at" &&
    threads.some((thread) => thread.group != null)
  ) {
    return [...threads];
  }
  return sortSidebarConversations(threads, view.sortOrder, Date.now(), view.grouping);
}

/** Saved machine order first; machines never placed follow, primary first. */
function compareMachineGroups(
  view: Pick<SidebarConversationView, "machineOrder" | "primaryEnvironmentId">,
) {
  return (left: EnvironmentId, right: EnvironmentId) => {
    const leftRank = view.machineOrder.indexOf(left);
    const rightRank = view.machineOrder.indexOf(right);
    if (leftRank >= 0 || rightRank >= 0) {
      if (leftRank < 0) return 1;
      if (rightRank < 0) return -1;
      if (leftRank !== rightRank) return leftRank - rightRank;
    } else {
      if (left === view.primaryEnvironmentId) return -1;
      if (right === view.primaryEnvironmentId) return 1;
    }
    return left.localeCompare(right);
  };
}

function sidebarMachineGroups<T extends { readonly environmentId: EnvironmentId }>(
  list: readonly T[],
  view: Omit<SidebarConversationView, "sortOrder">,
): T[][] {
  if (!isSidebarMachineGrouping(view.grouping)) return [[...list]];
  const groups = new Map<EnvironmentId, T[]>();
  for (const thread of list) {
    const group = groups.get(thread.environmentId) ?? [];
    group.push(thread);
    groups.set(thread.environmentId, group);
  }
  return [...groups.keys()].sort(compareMachineGroups(view)).map((id) => groups.get(id)!);
}

export function visibleSidebarKeys<
  T extends Pick<EnvironmentThreadShell, "environmentId" | "id"> & {
    readonly projectId?: ProjectId | null | undefined;
  },
>(
  threads: readonly T[],
  sectionByThreadKey: ReadonlyMap<string, SidebarSection>,
  view: Omit<SidebarConversationView, "sortOrder">,
): string[] {
  if (!isSidebarMachineGrouping(view.grouping) && !isSidebarProjectGrouping(view.grouping)) {
    return threads.map((thread) =>
      scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id)),
    );
  }
  const shelves = new Map<SidebarSection, T[]>();
  for (const thread of threads) {
    const key = scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id));
    const section = sectionByThreadKey.get(key);
    if (section === undefined) continue;
    const shelf = shelves.get(section) ?? [];
    shelf.push(thread);
    shelves.set(section, shelf);
  }
  return [...shelves.entries()].flatMap(([section, list]) =>
    groupSidebarRowsByMachine(list, section, view, (threadsToRender) =>
      threadsToRender.map((thread) => ({
        kind: "thread",
        key: scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id)),
        section,
      })),
    ).flatMap((item) => (item.kind === "thread" ? [item.key] : [])),
  );
}

function groupThreadsIntoProjects<
  T extends Pick<EnvironmentThreadShell, "environmentId" | "id"> & {
    readonly projectId?: ProjectId | null | undefined;
  },
>(
  visibleThreads: readonly T[],
  section: SidebarSection,
  view: Omit<SidebarConversationView, "sortOrder">,
  rowsOf: (list: readonly T[], section: SidebarSection, folderRow?: string) => SidebarListItem[],
  fallbackEnvId?: EnvironmentId,
): SidebarListItem[] {
  const projectBuckets = new Map<string, T[]>();
  const looseThreads: T[] = [];
  for (const thread of visibleThreads) {
    if (thread.projectId) {
      const pKey = fallbackEnvId
        ? String(thread.projectId)
        : `${thread.environmentId}:${String(thread.projectId)}`;
      const bucket = projectBuckets.get(pKey) ?? [];
      bucket.push(thread);
      projectBuckets.set(pKey, bucket);
    } else {
      looseThreads.push(thread);
    }
  }

  const items: SidebarListItem[] = [];
  for (const [, threadsInProject] of projectBuckets.entries()) {
    const threadEnvId = threadsInProject[0]!.environmentId;
    const rawProjectId = threadsInProject[0]!.projectId!;
    const envId = fallbackEnvId ?? threadEnvId;
    const folderKey = `sidebar-project:${envId}:${String(rawProjectId)}`;
    const isCollapsed = view.collapsedProjectFolders?.includes(folderKey) ?? false;

    items.push({
      kind: "marker",
      marker: "project-header",
      key: folderKey,
      environmentId: envId,
      projectId: rawProjectId,
      projectKey: String(rawProjectId),
      groupCount: threadsInProject.length,
    });

    const threadsToRender = isCollapsed
      ? threadsInProject.filter((t) => {
          const threadKey = scopedThreadKey(scopeThreadRef(t.environmentId, t.id));
          return view.selectedThreadKey === threadKey;
        })
      : threadsInProject;

    items.push(...rowsOf(threadsToRender, section, folderKey));
  }

  if (looseThreads.length > 0) {
    items.push(...rowsOf(looseThreads, section));
  }

  return items;
}

export function groupSidebarRowsByMachine<
  T extends Pick<EnvironmentThreadShell, "environmentId" | "id"> & {
    readonly projectId?: ProjectId | null | undefined;
  },
>(
  list: readonly T[],
  section: SidebarSection,
  view: Omit<SidebarConversationView, "sortOrder">,
  rowsOf: (list: readonly T[], section: SidebarSection, folderRow?: string) => SidebarListItem[],
): SidebarListItem[] {
  const isMachine = isSidebarMachineGrouping(view.grouping);
  const isProject = isSidebarProjectGrouping(view.grouping);
  if (!isMachine && !isProject) return rowsOf(list, section);

  if (!isMachine && isProject) {
    if (section !== "active") return rowsOf(list, section);
    return groupThreadsIntoProjects(list, section, view, rowsOf);
  }

  const groups = sidebarMachineGroups(list, view);
  return groups.flatMap((group, groupPosition): SidebarListItem[] => {
    const machineHeader: SidebarListItem = {
      kind: "marker",
      marker: "machine-header",
      key: `sidebar-machine:${section}:${group[0]!.environmentId}`,
      environmentId: group[0]!.environmentId,
      section,
      groupPosition,
      groupCount: groups.length,
    };

    const visibleThreads = group.filter((thread) =>
      machineGroupThreadVisible(thread, { ...view, section }),
    );

    if (section !== "active" || !isProject) {
      return [machineHeader, ...rowsOf(visibleThreads, section)];
    }

    return [
      machineHeader,
      ...groupThreadsIntoProjects(visibleThreads, section, view, rowsOf, group[0]!.environmentId),
    ];
  });
}

/** The machine order to save after moving one machine a step, or null at an edge. */
export function moveMachineGroup(
  environmentIds: Iterable<EnvironmentId>,
  view: Pick<SidebarConversationView, "machineOrder" | "primaryEnvironmentId">,
  environmentId: EnvironmentId,
  delta: -1 | 1,
): EnvironmentId[] | null {
  const visibleIds = [...new Set(environmentIds)].sort(compareMachineGroups(view));
  const index = visibleIds.indexOf(environmentId);
  const target = index + delta;
  if (index < 0 || target < 0 || target >= visibleIds.length) return null;
  [visibleIds[index], visibleIds[target]] = [visibleIds[target]!, visibleIds[index]!];
  return visibleIds;
}
