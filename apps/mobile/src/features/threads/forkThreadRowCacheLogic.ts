import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { OrchestrationV2CacheHud } from "@t3tools/contracts/orchestrationV2";

export type RowCacheThread = Pick<
  EnvironmentThreadShell,
  "environmentId" | "id" | "cacheHud" | "modelSelection"
>;

interface ThreadRowCachePlan {
  readonly hud: OrchestrationV2CacheHud | null;
  readonly showPolicyControl: boolean;
}

export interface ResolveThreadRowCacheOptions {
  readonly preview?: boolean | undefined;
  readonly policySupported?: boolean | undefined;
}

export function resolveThreadRowCachePlan(
  thread: RowCacheThread,
  options?: ResolveThreadRowCacheOptions,
): ThreadRowCachePlan | null {
  const hud = thread.cacheHud ?? null;
  const showPolicyControl = !options?.preview && options?.policySupported !== false;
  if (!hud && !showPolicyControl) return null;
  return {
    hud,
    showPolicyControl,
  };
}
