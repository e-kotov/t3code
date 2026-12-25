import { isRuntimeModeAbove, type RuntimeMode } from "@t3tools/contracts/providerPolicy";
import type { ServerSettings } from "@t3tools/contracts/settings";
import { withDefaultRuntimeMode } from "@t3tools/shared/forkProviderPermissions";

/**
 * Keeps provider defaults inside the policy: a locked `defaultRuntimeMode` replaces them, and a
 * ceiling lowers the ones above it. The stored values return when the policy goes.
 */
export function boundProviderPermissions(
  settings: ServerSettings,
  ceiling: RuntimeMode | undefined,
  defaultLocked: boolean,
): ServerSettings {
  const bounded = Object.entries(settings.providerInstances).flatMap(([id, instance]) => {
    const mode = instance.defaultRuntimeMode;
    if (mode === undefined) return [];
    if (defaultLocked) return [[id, withDefaultRuntimeMode(instance, null)] as const];
    return ceiling !== undefined && isRuntimeModeAbove(mode, ceiling)
      ? [[id, withDefaultRuntimeMode(instance, ceiling)] as const]
      : [];
  });
  return bounded.length === 0
    ? settings
    : {
        ...settings,
        providerInstances: { ...settings.providerInstances, ...Object.fromEntries(bounded) },
      };
}
