import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ScopedProjectRef } from "@t3tools/contracts/environment";
import {
  buildSidebarProjectPickerEntries,
  resolveSidebarProjectScope,
  type SidebarProjectSnapshot,
} from "../../sidebarProjectGrouping";

export type SidebarMachineScope = string | readonly string[] | null;

export function normalizeSidebarMachineScope(value: unknown): SidebarMachineScope {
  if (typeof value === "string") return value.trim() || null;
  if (!Array.isArray(value)) return null;
  const ids = [
    ...new Set(
      value
        .filter((id): id is string => typeof id === "string")
        .map((id) => id.trim())
        .filter(Boolean),
    ),
  ];
  return ids.length > 1 ? ids : (ids[0] ?? null);
}

export function sidebarMachineScopeIds(value: SidebarMachineScope): readonly EnvironmentId[] {
  return (value === null ? [] : typeof value === "string" ? [value] : value).map((id) =>
    EnvironmentId.make(id),
  );
}

export function makeSidebarMachineScopeItems(
  environments: readonly { readonly environmentId: EnvironmentId; readonly label: string }[],
  allLabel: string,
) {
  return [
    {
      kind: "machine" as const,
      value: "all-machines",
      label: allLabel,
      environmentId: null,
    },
    ...environments.map((environment) => ({
      kind: "machine" as const,
      value: `machine:${environment.environmentId}`,
      label: environment.label,
      environmentId: environment.environmentId,
    })),
  ];
}

/** Match only real machine rows, with the same NFC label normalization as project search. */
export function matchesMachineScopeLabel(
  machine: { readonly environmentId: EnvironmentId | null; readonly label: string },
  normalizedQuery: string,
  filter: { contains(label: string, query: string): boolean },
): boolean {
  return (
    machine.environmentId !== null &&
    filter.contains(machine.label.normalize("NFC"), normalizedQuery)
  );
}

export function selectedSidebarMachineIds(
  machineScopeItems: ReturnType<typeof makeSidebarMachineScopeItems>,
  scope: SidebarMachineScope,
): readonly EnvironmentId[] {
  const chosenEnvironmentScopes = machineScopeItems.filter(
    (item) =>
      item.kind === "machine" &&
      item.environmentId !== null &&
      sidebarMachineScopeIds(scope).includes(item.environmentId),
  );
  return chosenEnvironmentScopes.flatMap((item) =>
    item.kind === "machine" && item.environmentId !== null ? [item.environmentId] : [],
  );
}

export function toggleSidebarMachineScope(ids: readonly EnvironmentId[], id: EnvironmentId) {
  return ids.includes(id) ? ids.filter((candidate) => candidate !== id) : [...ids, id];
}

export function sidebarMachineScopeIncludes(ids: readonly EnvironmentId[], id: EnvironmentId) {
  return ids.length === 0 || ids.includes(id);
}

export function scopeSidebarProjectKeysToEnvironments(
  projectKeys: ReadonlySet<string> | null,
  environmentIds: readonly EnvironmentId[],
  projectRefs: readonly ScopedProjectRef[],
): ReadonlySet<string> | null {
  if (environmentIds.length === 0) return projectKeys;
  return new Set(
    projectRefs.flatMap((ref) => {
      const key = `${ref.environmentId}:${ref.projectId}`;
      return environmentIds.includes(ref.environmentId) &&
        (projectKeys === null || projectKeys.has(key))
        ? [key]
        : [];
    }),
  );
}

export function resolveSidebarProjectScopeForMachines(
  input: Parameters<typeof resolveSidebarProjectScope>[0] & {
    readonly environmentIds: readonly EnvironmentId[];
  },
) {
  const resolved = resolveSidebarProjectScope(input);
  return {
    ...resolved,
    scopedProjectKeys: scopeSidebarProjectKeysToEnvironments(
      resolved.scopedProjectKeys,
      input.environmentIds,
      input.groups.flatMap((project) => project.memberProjectRefs),
    ),
  };
}

/**
 * The machine filter that shows an opened thread it would hide: its machine is added, and the rest
 * stays filtered. A thread whose project the sidebar does not offer shows only without a filter.
 */
export function widenSidebarMachineScope(
  ids: readonly EnvironmentId[],
  hiddenThread: { readonly environmentId: EnvironmentId } | null,
  hasProject: boolean,
): readonly EnvironmentId[] {
  if (hiddenThread === null || ids.length === 0) return ids;
  if (!hasProject) return [];
  return ids.includes(hiddenThread.environmentId) ? ids : [...ids, hiddenThread.environmentId];
}

/** Adds an opened thread's project, unless only the machine filter hides the thread. */
export function widenSidebarProjectScope(
  keys: readonly string[],
  chosenGroups: ReadonlyArray<{ readonly projectKey: string }>,
  projectKey: string,
): readonly string[] {
  // Without a chosen project all of them show, so adding one would hide the others.
  return chosenGroups.length === 0 || chosenGroups.some((group) => group.projectKey === projectKey)
    ? keys
    : [...keys, projectKey];
}

/** Provider fallback must not escape the user's selected or hidden-machine scope. */
export function scopedProviderFallbackProjects<T extends { environmentId: EnvironmentId }>(
  projects: readonly T[],
  origin: EnvironmentId,
  scope: SidebarMachineScope,
  excluded: readonly EnvironmentId[],
): readonly T[] {
  const ids = sidebarMachineScopeIds(scope);
  if (!sidebarMachineScopeIncludes(ids, origin) || excluded.includes(origin)) return [];
  return projects.filter(
    (project) =>
      sidebarMachineScopeIncludes(ids, project.environmentId) &&
      !excluded.includes(project.environmentId),
  );
}

export function scopeSidebarProjectRefs(
  groups: readonly Pick<SidebarProjectSnapshot, "memberProjectRefs">[],
  environmentIds: readonly EnvironmentId[],
) {
  return groups
    .flatMap((project) => project.memberProjectRefs)
    .filter((ref) => sidebarMachineScopeIncludes(environmentIds, ref.environmentId));
}

export function resolveSidebarFolderThreadTarget(
  group: SidebarProjectSnapshot,
  environmentIds: readonly EnvironmentId[],
  preferredProjectRef: ScopedProjectRef | null,
) {
  const [entry] = buildSidebarProjectPickerEntries({
    groups: [
      {
        ...group,
        memberProjects: group.memberProjects.filter((member) =>
          sidebarMachineScopeIncludes(environmentIds, member.environmentId),
        ),
        memberProjectRefs: group.memberProjectRefs.filter((member) =>
          sidebarMachineScopeIncludes(environmentIds, member.environmentId),
        ),
      },
    ],
    preferredProjectRef,
  });
  return entry?.targetProject ?? (environmentIds.length === 0 ? group : undefined);
}
