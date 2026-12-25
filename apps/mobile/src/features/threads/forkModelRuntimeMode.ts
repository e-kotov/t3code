import type { RuntimeMode } from "@t3tools/contracts/providerPolicy";

import {
  compatibleRuntimeModeForChoices,
  runtimeModeChoicesForSupportedModes,
} from "./thread-settings-options";

/**
 * The mode to store when the model changes, or null to store none. A picked mode the new provider
 * lacks falls back; a default is left alone, since storing it would turn it into a pick and hide
 * the new provider's own default.
 */
export function runtimeModeToStoreForModel(input: {
  readonly runtimeMode: RuntimeMode;
  readonly followsModel: boolean;
  readonly supportedRuntimeModes: ReadonlyArray<RuntimeMode> | undefined;
}): RuntimeMode | null {
  if (input.followsModel) return null;
  const mode = compatibleRuntimeModeForChoices(
    input.runtimeMode,
    runtimeModeChoicesForSupportedModes(input.supportedRuntimeModes),
  );
  return mode === input.runtimeMode ? null : mode;
}
