import type { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import type { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import type { RuntimeMode } from "@t3tools/contracts/providerPolicy";
import { defaultRuntimeModeFor } from "@t3tools/shared/forkProviderPermissions";

import { type ComposerThreadTarget, useComposerDraftStore } from "../../composerDraftStore";
import { readEnvironment } from "../../state/environments";

/**
 * A mode picked in the composer applies to every thread of a multi-model send. Without a pick,
 * each thread starts in its own provider's default. Read before the send clears the draft.
 */
export function readMultipleModelRuntimeModes(input: {
  readonly environmentId: EnvironmentId;
  readonly projectId: ProjectId;
  readonly draftTarget: ComposerThreadTarget;
  readonly runtimeMode: RuntimeMode;
}): (instanceId: ProviderInstanceId) => RuntimeMode {
  const picked = useComposerDraftStore.getState().getComposerDraft(input.draftTarget)?.runtimeMode;
  const settings = readEnvironment(input.environmentId)?.serverConfig?.settings;
  return picked != null || settings === undefined
    ? () => input.runtimeMode
    : (instanceId) => defaultRuntimeModeFor(settings, input.projectId, instanceId);
}
