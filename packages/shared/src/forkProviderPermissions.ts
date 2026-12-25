import type { ProjectId } from "@t3tools/contracts/baseSchemas";
import type { ExecutionEnvironmentCapabilities } from "@t3tools/contracts/environment";
import { isManagedSettingPath, type ManagedPolicySummary } from "@t3tools/contracts/managedPolicy";
import type {
  ProviderInstanceConfig,
  ProviderInstanceId,
} from "@t3tools/contracts/providerInstance";
import { isRuntimeModeAbove, type RuntimeMode } from "@t3tools/contracts/providerPolicy";
import type { ServerSettings } from "@t3tools/contracts/settings";

type PermissionSettings = Pick<
  ServerSettings,
  "defaultRuntimeMode" | "projectSettingsOverrides" | "providerInstances"
>;

/**
 * The mode a new thread starts in when nobody picked one: the project's own default, else the
 * provider instance's, else the environment's. Takes raw or project-resolved settings.
 */
export function defaultRuntimeModeFor(
  settings: PermissionSettings,
  projectId: ProjectId | null | undefined,
  instanceId: ProviderInstanceId | null | undefined,
): RuntimeMode {
  const project =
    projectId == null
      ? undefined
      : settings.projectSettingsOverrides[projectId]?.defaultRuntimeMode;
  if (project !== undefined) return project;
  const provider =
    instanceId == null ? undefined : settings.providerInstances[instanceId]?.defaultRuntimeMode;
  return provider ?? settings.defaultRuntimeMode;
}

/**
 * The mode a draft shows and sends in when nobody picked one. A draft for several models has one
 * mode for all its threads: the narrowest of their defaults, so none starts broader than shown.
 */
export function draftDefaultRuntimeMode(
  settings: PermissionSettings,
  projectId: ProjectId | null | undefined,
  activeInstanceId: ProviderInstanceId | null | undefined,
  multipleModelSelections: ReadonlyArray<{ readonly instanceId: ProviderInstanceId }> | null,
): RuntimeMode {
  const instanceIds = multipleModelSelections?.length
    ? multipleModelSelections.map((selection) => selection.instanceId)
    : [activeInstanceId];
  return instanceIds
    .map((instanceId) => defaultRuntimeModeFor(settings, projectId, instanceId))
    .reduce((narrowest, mode) => (isRuntimeModeAbove(narrowest, mode) ? mode : narrowest));
}

/** `null` removes the provider's own default. */
export function withDefaultRuntimeMode(
  instance: ProviderInstanceConfig,
  mode: RuntimeMode | null,
): ProviderInstanceConfig {
  const { defaultRuntimeMode: _previous, ...rest } = instance;
  return mode === null ? rest : { ...rest, defaultRuntimeMode: mode };
}

const RUNTIME_MODES = [
  "approval-required",
  "auto-accept-edits",
  "auto",
  "full-access",
] as const satisfies ReadonlyArray<RuntimeMode>;

/** What a provider's page offers, or null on a server that would drop the choice. */
export function providerPermissionChoices(input: {
  readonly instance: ProviderInstanceConfig;
  readonly supportedRuntimeModes: ReadonlyArray<RuntimeMode> | undefined;
  readonly capabilities: Pick<ExecutionEnvironmentCapabilities, "providerPermissions"> | undefined;
  readonly managedPolicy: ManagedPolicySummary | undefined;
}) {
  if (input.capabilities?.providerPermissions !== true) return null;
  const selected = input.instance.defaultRuntimeMode ?? null;
  const supported = input.supportedRuntimeModes ?? [];
  return {
    selected,
    // An administrator's locked default applies to every provider.
    locked: isManagedSettingPath(input.managedPolicy, "defaultRuntimeMode"),
    // A stored mode the provider stopped supporting stays listed, so it can be seen and changed.
    modes: RUNTIME_MODES.filter(
      (mode) => supported.length === 0 || supported.includes(mode) || mode === selected,
    ),
  };
}
