import type { ProviderInstanceConfig } from "@t3tools/contracts/providerInstance";
import type { ServerConfig, ServerProvider } from "@t3tools/contracts/server";
import {
  providerPermissionChoices,
  withDefaultRuntimeMode,
} from "@t3tools/shared/forkProviderPermissions";
import { useGT, useMessages } from "gt-react-native";

import { ListChoiceRow } from "../../components/ui/ListChoiceRow";
import {
  RUNTIME_MODE_CHOICES,
  withManagedRuntimeModeLimits,
} from "../threads/thread-settings-options";
import { SettingsSection } from "./components/SettingsSection";

/** The permission mode this provider's new threads start in, instead of the environment's. */
export function ForkProviderPermissions(props: {
  readonly config: Pick<ServerConfig, "environment" | "managedPolicy">;
  readonly instance: ProviderInstanceConfig;
  readonly provider: ServerProvider | undefined;
  readonly disabled: boolean;
  readonly onApply: (next: ProviderInstanceConfig) => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const { config, instance } = props;
  const choices = providerPermissionChoices({
    instance,
    supportedRuntimeModes: props.provider?.supportedRuntimeModes,
    capabilities: config.environment.capabilities,
    managedPolicy: config.managedPolicy,
  });
  if (choices === null) return null;
  const { selected, modes, locked } = choices;
  const disabled = props.disabled || locked;
  const offered = withManagedRuntimeModeLimits(
    RUNTIME_MODE_CHOICES.filter((choice) => modes.includes(choice.mode)),
    [config.managedPolicy],
    m,
  );
  return (
    <SettingsSection title={gt`Default permissions`}>
      <ListChoiceRow
        label={gt`Use default`}
        selected={selected === null}
        disabled={disabled}
        onPress={() => {
          if (selected !== null) props.onApply(withDefaultRuntimeMode(instance, null));
        }}
      />
      {offered.map((choice) => (
        <ListChoiceRow
          key={choice.mode}
          label={m(choice.label)}
          description={choice.disabledReason ?? m(choice.description)}
          selected={selected === choice.mode}
          separated
          disabled={disabled || choice.disabledReason !== undefined}
          onPress={() => {
            if (selected !== choice.mode)
              props.onApply(withDefaultRuntimeMode(instance, choice.mode));
          }}
        />
      ))}
    </SettingsSection>
  );
}
