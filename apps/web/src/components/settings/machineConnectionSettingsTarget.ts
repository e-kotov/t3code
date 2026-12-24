import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";

export function machineConnectionSettingsTargetId(environmentId: EnvironmentId) {
  return `machine-connection-${environmentId}`;
}
