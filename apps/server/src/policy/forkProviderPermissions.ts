import { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { isRuntimeModeAbove, type RuntimeMode } from "@t3tools/contracts/providerPolicy";
import type { ServerSettings } from "@t3tools/contracts/settings";
import { withDefaultRuntimeMode } from "@t3tools/shared/forkProviderPermissions";

/**
 * Keeps provider defaults inside the policy: a locked `defaultRuntimeMode` replaces them, and a
 * ceiling lowers the ones above it. `keepStoredProviderPermissions` keeps the stored values.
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

/**
 * Clients send a whole provider back on every edit, with the bounded default they were shown.
 * Keeps the user's stored one in its place, so it returns when the policy goes.
 */
export function keepStoredProviderPermissions(
  next: ServerSettings,
  stored: ServerSettings,
  ceiling: RuntimeMode | undefined,
  defaultLocked: boolean,
): ServerSettings {
  const shown = boundProviderPermissions(stored, ceiling, defaultLocked).providerInstances;
  const kept = Object.entries(stored.providerInstances).flatMap(([id, instance]) => {
    const instanceId = ProviderInstanceId.make(id);
    const mode = instance.defaultRuntimeMode;
    const shownMode = shown[instanceId]?.defaultRuntimeMode;
    const incoming = next.providerInstances[instanceId];
    return mode !== undefined &&
      mode !== shownMode &&
      incoming !== undefined &&
      incoming.defaultRuntimeMode === shownMode
      ? [[id, withDefaultRuntimeMode(incoming, mode)] as const]
      : [];
  });
  return kept.length === 0
    ? next
    : { ...next, providerInstances: { ...next.providerInstances, ...Object.fromEntries(kept) } };
}
