import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { scopedProviderFallbackProjects } from "../components/sidebar/sidebarMachineScope";
import { useUiStateStore } from "../uiStateStore";

export function readScopedProviderFallbackProjects<T extends { environmentId: EnvironmentId }>(
  projects: readonly T[],
  origin: EnvironmentId,
): readonly T[] {
  const { sidebarEnvironmentScopeId, sidebarExcludedEnvironmentIds } = useUiStateStore.getState();
  return scopedProviderFallbackProjects(
    projects,
    origin,
    sidebarEnvironmentScopeId,
    sidebarExcludedEnvironmentIds,
  );
}
