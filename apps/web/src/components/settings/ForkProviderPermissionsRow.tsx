import { useAtomValue } from "@effect/atom-react";
import { managedRuntimeModeDenial } from "@t3tools/client-runtime/contract-labels";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ManagedPolicySummary } from "@t3tools/contracts/managedPolicy";
import type { ProviderInstanceConfig } from "@t3tools/contracts/providerInstance";
import type { ServerProvider } from "@t3tools/contracts/server";
import {
  providerPermissionChoices,
  withDefaultRuntimeMode,
} from "@t3tools/shared/forkProviderPermissions";
import { useGT, useMessages } from "gt-react";

import { serverEnvironment } from "../../state/server";
import { runtimeModeConfig } from "../chat/runtimeModeConfig";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { SettingsRow } from "./settingsLayout";

const FOLLOW_DEFAULT = "default";

interface RowProps {
  readonly instance: ProviderInstanceConfig;
  readonly liveProvider: ServerProvider | undefined;
  readonly readOnly: boolean;
  readonly onUpdate: (next: ProviderInstanceConfig) => void;
}

/** The permission mode this provider's new threads start in, instead of the environment's. */
export function ForkProviderPermissionsRow({
  environmentId,
  ...row
}: RowProps & { readonly environmentId: EnvironmentId | undefined }) {
  const config = useAtomValue(serverEnvironment.configValueAtom(environmentId ?? null));
  const choices = providerPermissionChoices({
    instance: row.instance,
    supportedRuntimeModes: row.liveProvider?.supportedRuntimeModes,
    capabilities: config?.environment.capabilities,
    managedPolicy: config?.managedPolicy,
  });
  return choices === null ? null : (
    <ProviderPermissionsSelect {...row} choices={choices} managedPolicy={config?.managedPolicy} />
  );
}

export function ProviderPermissionsSelect({
  instance,
  readOnly,
  onUpdate,
  choices,
  managedPolicy,
}: Omit<RowProps, "liveProvider"> & {
  readonly choices: NonNullable<ReturnType<typeof providerPermissionChoices>>;
  readonly managedPolicy: ManagedPolicySummary | undefined;
}) {
  const gt = useGT();
  const m = useMessages();
  const { selected, modes, locked } = choices;
  const followLabel = gt`Use default`;
  return (
    <SettingsRow
      title={gt`Default permissions`}
      description={gt`Default permissions for new threads. Projects can override them.`}
      control={
        <Select
          value={selected ?? FOLLOW_DEFAULT}
          disabled={readOnly || locked}
          onValueChange={(value) => {
            const mode = modes.find((candidate) => candidate === value) ?? null;
            if (mode !== selected) onUpdate(withDefaultRuntimeMode(instance, mode));
          }}
        >
          <SelectTrigger size="sm" aria-label={gt`Default permissions`}>
            <SelectValue>
              {selected === null ? followLabel : m(runtimeModeConfig[selected].label)}
            </SelectValue>
          </SelectTrigger>
          <SelectPopup align="end" alignItemWithTrigger={false}>
            <SelectItem value={FOLLOW_DEFAULT}>{followLabel}</SelectItem>
            {modes.map((mode) => {
              const { icon: Icon, label, description } = runtimeModeConfig[mode];
              const denial = managedRuntimeModeDenial(managedPolicy, mode, m);
              return (
                <SelectItem
                  key={mode}
                  value={mode}
                  disabled={denial !== undefined}
                  className="min-w-64"
                >
                  <div className="grid gap-0.5">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Icon className="size-3.5 shrink-0 text-muted-foreground" />
                      {m(label)}
                    </span>
                    <span className="text-xs leading-4 text-muted-foreground">
                      {denial ?? m(description)}
                    </span>
                  </div>
                </SelectItem>
              );
            })}
          </SelectPopup>
        </Select>
      }
    />
  );
}
