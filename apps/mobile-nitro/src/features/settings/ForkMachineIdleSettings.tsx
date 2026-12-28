import { useAtomValue } from "@effect/atom-react";
import { runAtomCommand } from "@t3tools/client-runtime/state/runtime";
import { AuthSettingsWriteScope } from "@t3tools/contracts/auth";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ServerSettingsPatch } from "@t3tools/contracts/settings";
import { idleCompactionModeLabel } from "@t3tools/client-runtime/contract-labels";
import {
  idleThreadModePatch,
  idleThreadProviderRows,
  idleThreadState,
  MAX_IDLE_MINUTES,
  machineIdlePolicy,
  ORCHESTRATOR_IDLE_MODES,
  orchestratorIdleMode,
  orchestratorIdleModePatch,
} from "@t3tools/shared/threadCachePolicy";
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
  NITRO_IDLE_MODES,
  parseIdleNumber,
} from "./forkMachineIdle.ts";

/**
 * apps/mobile's MachineIdleSettings: one machine-wide rule for idle threads (when you return, before cache expiry or never) with each provider's idle time and compaction threshold. Older servers receive only compatible modes; read-only without the settings-write scope.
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
  if (config == null) return null;
  const settings = config.settings;
  const policy = machineIdlePolicy(settings);
  const machine = { settings, capabilities: config.environment.capabilities };
  const state = idleThreadState(machine);
  const hasPolicy = machine.capabilities?.machineIdlePolicy === true;
  const aware = machine.capabilities?.modelAwareIdlePolicy === true;
  const providerRows = idleThreadProviderRows(machine.capabilities);
  const orchestratorMode = orchestratorIdleMode(policy);
  const modeLabels = {
    default: m(msg("Use default")),
    custom: m(msg("Custom")),
    off: m(msg("Off")),
  };
  const save = (patch: ServerSettingsPatch) => {
    if (!canWrite) return;
    void runAtomCommand(appAtomRegistry, serverEnvironment.updateSettings, {
      environmentId,
      input: { patch },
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
  const title = m(msg("Compact idle threads"));
  const claudeOnly = m(
    msg(
      "This machine covers large idle Claude threads only. “Never” is unavailable while a Claude account has another setting.",
    ),
  );
  const description = {
    beforeCacheExpires: hasPolicy
      ? aware
        ? m(
            msg(
              "Compact eligible Claude, Codex and Antigravity threads before their cache expires. Threads set to Off are left alone; other thread choices follow this machine’s setting. A scheduled run that can reuse the cache takes priority.",
            ),
          )
        : m(
            msg(
              "Compact a large idle thread once, shortly before its prompt cache should expire. Works with Claude, Codex and Antigravity.",
            ),
          )
      : claudeOnly,
    onReturn: hasPolicy
      ? m(msg("Offer to compact a large idle Claude thread when you come back to it."))
      : claudeOnly,
    off: m(msg("Never compact an idle thread automatically.")),
    legacy: m(
      msg(
        "Older settings still apply on this machine, for some threads or only for Claude. Choose again to replace them. If “Never” is unavailable, change the Claude account’s own setting first.",
      ),
    ),
    warm: m(msg("“Keep warm” is being removed. Choose another setting.")),
  }[state];
  return (
    <View layout={{ gap: 28 }}>
      <GroupedSection
        title={props.machineLabel === undefined ? title : `${title} · ${props.machineLabel}`}
        footer={description}
      >
        {NITRO_IDLE_MODES.map((value) => {
          const patch = idleThreadModePatch(machine, value);
          return (
            <ChoiceRow
              key={value}
              title={idleCompactionModeLabel(value, m)}
              selected={state === value}
              disabled={!canWrite || patch === null}
              onPress={() => {
                if (patch !== null && state !== value) save(patch);
              }}
            />
          );
        })}
      </GroupedSection>
      {hasPolicy && state === "beforeCacheExpires"
        ? providerRows.map(({ driver, label }) => {
            const current = policy[driver];
            const custom = driver === "antigravityOrchestrator";
            const limits = typeof current === "object" ? current : null;
            const idleTitle = m(msg("Idle time (min)"));
            const contextTitle = m(msg("Minimum context (k tokens)"));
            const contextThousands = (limits?.minContextTokens ?? 0) / 1_000;
            return (
              <GroupedSection key={driver} title={label}>
                {custom
                  ? ORCHESTRATOR_IDLE_MODES.map((mode) => (
                      <ChoiceRow
                        key={mode}
                        title={modeLabels[mode]}
                        selected={orchestratorMode === mode}
                        disabled={!canWrite}
                        onPress={() => {
                          if (mode !== orchestratorMode) save(orchestratorIdleModePatch(mode));
                        }}
                      />
                    ))
                  : null}
                {limits === null ? null : (
                  <>
                    <GroupedRow
                      title={idleTitle}
                      detail={String(limits.idleMinutes)}
                      disabled={!canWrite}
                      onPress={() =>
                        void editNumber({
                          title: m(msg`${{ provider: label }} · ${{ setting: idleTitle }}`),
                          value: limits.idleMinutes,
                          max: MAX_IDLE_MINUTES[custom ? "antigravity" : driver],
                          onSave: (idleMinutes) =>
                            save({ machineIdlePolicy: { [driver]: { idleMinutes } } }),
                        })
                      }
                    />
                    <GroupedRow
                      title={contextTitle}
                      detail={String(contextThousands)}
                      disabled={!canWrite}
                      onPress={() =>
                        void editNumber({
                          title: m(msg`${{ provider: label }} · ${{ setting: contextTitle }}`),
                          value: contextThousands,
                          max: IDLE_CONTEXT_THOUSANDS_MAX,
                          onSave: (value) =>
                            save({
                              machineIdlePolicy: { [driver]: { minContextTokens: value * 1_000 } },
                            }),
                        })
                      }
                    />
                  </>
                )}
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
