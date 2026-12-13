import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { OrchestrationV2CacheHud } from "@t3tools/contracts";

export type RowCacheThread = Pick<
  EnvironmentThreadShell,
  "environmentId" | "id" | "cacheHud" | "modelSelection"
>;

export function resolveThreadRowCachePlan(
  thread: RowCacheThread,
  preview?: boolean,
): { readonly hud: OrchestrationV2CacheHud; readonly showPolicyControl: boolean } | null {
  if (!thread.cacheHud) return null;
  return {
    hud: thread.cacheHud,
    showPolicyControl: !preview,
  };
}
