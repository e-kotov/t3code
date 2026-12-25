import { managedRuntimeModeDenial } from "@t3tools/client-runtime/contract-labels";
import type { ProviderInstanceConfig } from "@t3tools/contracts/providerInstance";
import type { RuntimeMode } from "@t3tools/contracts/providerPolicy";
import type { ServerConfig, ServerProvider } from "@t3tools/contracts/server";
import {
  providerPermissionChoices,
  withDefaultRuntimeMode,
} from "@t3tools/shared/forkProviderPermissions";
import { msg } from "gt-i18n";

import { useMessages } from "../../i18n/messages.ts";
import { GroupedSection } from "../../ui/Grouped.tsx";
import { ChoiceRow } from "./controls.tsx";

const MODE_TEXT = {
  "approval-required": {
    title: msg("Supervised"),
    description: msg("Ask before commands and file changes."),
  },
  "auto-accept-edits": {
    title: msg("Auto-accept edits"),
    description: msg("Auto-approve edits, ask before other actions."),
  },
  auto: {
    title: msg("Auto"),
    description: msg("Supported providers approve routine actions; others still ask."),
  },
  "full-access": {
    title: msg("Full access"),
    description: msg("Allow commands and edits without prompts."),
  },
} as const satisfies Record<RuntimeMode, unknown>;

/** The permission mode this provider's new threads start in, instead of the environment's. */
export function ForkProviderPermissions(props: {
  readonly config: Pick<ServerConfig, "environment" | "managedPolicy">;
  readonly instance: ProviderInstanceConfig;
  readonly provider: ServerProvider | undefined;
  readonly disabled: boolean;
  readonly onApply: (next: ProviderInstanceConfig) => void;
}) {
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
  return (
    <GroupedSection title={m(msg("Default permissions"))}>
      <ChoiceRow
        title={m(msg("Use default"))}
        selected={selected === null}
        disabled={disabled}
        onPress={() => {
          if (selected !== null) props.onApply(withDefaultRuntimeMode(instance, null));
        }}
      />
      {modes.map((mode) => {
        const denial = managedRuntimeModeDenial(config.managedPolicy, mode, m);
        return (
          <ChoiceRow
            key={mode}
            title={m(MODE_TEXT[mode].title)}
            description={denial ?? m(MODE_TEXT[mode].description)}
            selected={selected === mode}
            disabled={disabled || denial !== undefined}
            onPress={() => {
              if (selected !== mode) props.onApply(withDefaultRuntimeMode(instance, mode));
            }}
          />
        );
      })}
    </GroupedSection>
  );
}
