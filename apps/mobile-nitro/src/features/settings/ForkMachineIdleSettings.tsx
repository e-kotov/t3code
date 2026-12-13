import { useAtomValue } from "@effect/atom-react";
import { runAtomCommand } from "@t3tools/client-runtime/state/runtime";
import {
  AuthSettingsWriteScope,
  type EnvironmentId,
  type ServerSettingsPatch,
} from "@t3tools/contracts";
import { IDLE_THREAD_PROVIDERS, machineIdlePolicy } from "@t3tools/shared/threadCachePolicy";
import { msg } from "gt-i18n";
import { View } from "nitro-ui-renderer";

import { useMessages } from "../../i18n/messages.ts";
import { appAtomRegistry } from "../../state/registry.ts";
import { serverEnvironment, useEnvironmentScope } from "../../state/server.ts";
import { GroupedRow, GroupedSection } from "../../ui/Grouped.tsx";
import { prompt } from "../../ui/uikit.ts";
import { ChoiceRow } from "./controls.tsx";
import { settingsTargetsAtom } from "./EnvironmentPicker.tsx";
import {
  IDLE_CONTEXT_THOUSANDS_MAX,
  IDLE_MINUTES_MAX,
  parseIdleNumber,
} from "./forkMachineIdle.ts";

type IdlePatch = NonNullable<ServerSettingsPatch["machineIdlePolicy"]>;

/**
 * apps/mobile's MachineIdleSettings: one machine-wide rule for idle threads (off, keep warm or
 * compact) with each provider's idle time and compaction threshold. Hidden on servers without
 * machine idle policies; read-only without the settings-write scope.
 */
export function ForkMachineIdleSettings(props: {
  readonly environmentId: EnvironmentId;
  /** Names the machine when Settings lists several. */
  readonly machineLabel?: string;
}) {
  const { environmentId } = props;
  const m = useMessages();
  const config = useAtomValue(serverEnvironment.configValueAtom(environmentId));
  const canWrite = useEnvironmentScope(environmentId, AuthSettingsWriteScope);
  if (config == null || config.environment.capabilities?.machineIdlePolicy !== true) return null;
  const settings = config.settings;
  const policy = machineIdlePolicy(settings);
  const configured = settings.machineIdlePolicy !== undefined;
  const save = (patch: IdlePatch) => {
    if (!canWrite) return;
    void runAtomCommand(appAtomRegistry, serverEnvironment.updateSettings, {
      environmentId,
      input: { patch: { machineIdlePolicy: patch } },
    });
  };
  const editNumber = async (input: {
    readonly title: string;
    readonly value: number;
    readonly max: number;
    readonly onSave: (value: number) => void;
  }) => {
    const raw = await prompt({
      title: input.title,
      initialValue: String(input.value),
      confirmText: m(msg("Save")),
    });
    const value = raw === undefined ? null : parseIdleNumber(raw, input.max);
    if (value !== null && value !== input.value) input.onSave(value);
  };
  const modes = [
    { value: "off", label: m(msg("Off")) },
    { value: "warm", label: m(msg("Keep warm")) },
    { value: "compact", label: m(msg("Compact")) },
  ] as const;
  const title = m(msg("While idle"));
  return (
    <View layout={{ gap: 28 }}>
      <GroupedSection
        title={props.machineLabel === undefined ? title : `${title} · ${props.machineLabel}`}
        footer={
          !configured
            ? m(msg("Choose a mode to replace this machine’s current idle rules."))
            : policy.mode === "warm"
              ? m(msg("Send one short request per idle thread. This uses quota."))
              : policy.mode === "compact"
                ? m(msg("Compact large idle threads once when the provider supports it."))
                : m(msg("Take no idle action."))
        }
      >
        {modes.map(({ value, label }) => (
          <ChoiceRow
            key={value}
            title={label}
            selected={configured && value === policy.mode}
            disabled={!canWrite}
            onPress={() => save({ mode: value })}
          />
        ))}
      </GroupedSection>
      {configured
        ? IDLE_THREAD_PROVIDERS.map(({ driver, label }) => {
            const idleTitle = m(msg("Idle time (min)"));
            const contextTitle = m(msg("Minimum context (k tokens)"));
            const contextThousands = policy[driver].minContextTokens / 1_000;
            return (
              <GroupedSection key={driver} title={label}>
                <GroupedRow
                  title={idleTitle}
                  detail={String(policy[driver].idleMinutes)}
                  disabled={!canWrite || policy.mode === "off"}
                  onPress={() =>
                    void editNumber({
                      title: m(msg`${{ provider: label }} · ${{ setting: idleTitle }}`),
                      value: policy[driver].idleMinutes,
                      max: IDLE_MINUTES_MAX,
                      onSave: (idleMinutes) => save({ [driver]: { idleMinutes } }),
                    })
                  }
                />
                {policy.mode === "compact" ? (
                  <GroupedRow
                    title={contextTitle}
                    detail={String(contextThousands)}
                    disabled={!canWrite}
                    onPress={() =>
                      void editNumber({
                        title: m(msg`${{ provider: label }} · ${{ setting: contextTitle }}`),
                        value: contextThousands,
                        max: IDLE_CONTEXT_THOUSANDS_MAX,
                        onSave: (value) => save({ [driver]: { minContextTokens: value * 1_000 } }),
                      })
                    }
                  />
                ) : null}
              </GroupedSection>
            );
          })
        : null}
    </View>
  );
}

/** One idle section per environment Settings shows; mounted beside the Providers list. */
export function ForkMachineIdleSections() {
  const targets = useAtomValue(settingsTargetsAtom);
  return (
    <>
      {targets.map((target) => (
        <ForkMachineIdleSettings
          key={target.environmentId}
          environmentId={target.environmentId}
          {...(targets.length > 1 ? { machineLabel: target.label } : {})}
        />
      ))}
    </>
  );
}
