export interface ProjectRefLike {
  readonly environmentId: string;
  readonly projectId: string;
}

export interface ProjectGroupLike {
  readonly projectKey: string;
  readonly archived: boolean;
  readonly memberProjectRefs: readonly ProjectRefLike[];
}

/** The project's sidebar group key; null without a project or for an archived one. */
export function sidebarProjectScopeKeyFor(
  projectRef: { readonly environmentId: string; readonly projectId: string | null } | null,
  groups: readonly ProjectGroupLike[],
): string | null {
  if (projectRef?.projectId == null) return null;
  const group = groups.find((candidate) =>
    candidate.memberProjectRefs.some(
      (ref) =>
        ref.environmentId === projectRef.environmentId && ref.projectId === projectRef.projectId,
    ),
  );
  return group && !group.archived ? group.projectKey : null;
}

/** As the thread menu's "Filter by project": clear a scope holding the project, else narrow. */
export function toggleSidebarProjectScope(
  current: readonly string[],
  projectKey: string,
): string[] {
  return current.includes(projectKey) ? [] : [projectKey];
}
