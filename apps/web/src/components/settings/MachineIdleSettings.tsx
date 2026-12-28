import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { IdleCompactionMode, ServerSettingsPatch } from "@t3tools/contracts/settings";
import { idleCompactionModeLabel } from "@t3tools/client-runtime/contract-labels";
import {
  ANTIGRAVITY_ORCHESTRATOR_LABEL,
  cannotCopyOrchestratorIdleSetting,
  claudeAccountPreventsNever,
  copyIdleThreadSettingsPatch,
  IDLE_THREAD_DEFAULTS,
  idleThreadModePatch,
  idleThreadProviderRows,
  idleThreadState,
  MAX_IDLE_MINUTES,
  machineIdlePolicy,
  ORCHESTRATOR_IDLE_MODES,
  orchestratorIdleMode,
  orchestratorIdleModePatch,
  sameIdleThreadSettings,
  shouldCopyIdleThreadSettings,
  type IdleThreadMachine,
  type IdleThreadProvider,
} from "@t3tools/shared/threadCachePolicy";
import { useGT, useMessages } from "gt-react";
import { useState } from "react";

import { useEnvironments } from "../../state/environments";
import { serverEnvironment } from "../../state/server";
import { useAtomCommand } from "../../state/use-atom-command";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { toastManager } from "../ui/toast";
import { AdvancedSettings } from "./AdvancedSettings";
import { CompactIdleThreadsRow } from "./SettingsPanels";
import { useOptionalSettingsScope, useSettingsScope } from "./SettingsScopeContext";
import { SettingResetButton, SettingsRow } from "./settingsLayout";
import { useSearchableSetting } from "./settingsSearch";
import { useScopedSettingsWriteAllowed, useUpdateScopedSettings } from "./useScopedSettings";

const MODES = [
  "onReturn",
  "beforeCacheExpires",
  "off",
] as const satisfies ReadonlyArray<IdleCompactionMode>;

export interface IdleThreadMachineTarget extends IdleThreadMachine {
  readonly environmentId: EnvironmentId;
  readonly label: string;
}

/** The Providers panel can render without a settings scope, as its tests do. */
export function MachineIdleSettings() {
  return useOptionalSettingsScope() === null ? null : <ScopedMachineIdleSettings />;
}

function ScopedMachineIdleSettings() {
  const gt = useGT();
  const { connectedEnvironments, targets } = useSettingsScope();
  const { environments } = useEnvironments();
  const canWrite = useScopedSettingsWriteAllowed();
  const update = useUpdateScopedSettings();
  const persist = useAtomCommand(serverEnvironment.updateSettings, {
    label: "idle thread settings",
    reportFailure: false,
  });
  const environment = connectedEnvironments[0];
  const settings = targets[0]?.settings;
  const capabilities = environment?.serverConfig?.environment.capabilities;
  if (environment === undefined || settings === undefined) return <CompactIdleThreadsRow />;
  // Upstream servers have one mode for Claude, which upstream's own row edits. It does not see the
  // thread choices that older fork servers still act on, or the accounts that rule out "Never".
  if (
    capabilities?.machineIdlePolicy !== true &&
    idleThreadState({ settings, capabilities }) !== "legacy" &&
    !claudeAccountPreventsNever({ settings, capabilities })
  )
    return <CompactIdleThreadsRow />;
  const { environmentId, label } = environment;
  const others = environments.flatMap((entry): IdleThreadMachineTarget[] =>
    entry.environmentId !== environmentId &&
    entry.connection.phase === "connected" &&
    entry.serverConfig !== null
      ? [
          {
            environmentId: entry.environmentId,
            label: entry.label,
            settings: entry.serverConfig.settings,
            capabilities: entry.serverConfig.environment.capabilities,
          },
        ]
      : [],
  );
  return (
    <IdleThreadSettings
      serverScoped
      machine={{ environmentId, label, settings, capabilities }}
      unsaved={
        !sameIdleThreadSettings(
          { settings, capabilities },
          { settings: environment.serverConfig?.settings ?? settings, capabilities },
        )
      }
      others={others}
      canWrite={canWrite}
      onSave={(patch, onFailed) => update(patch, onFailed === undefined ? undefined : { onFailed })}
      onSaveElsewhere={async (target, patch) => {
        const result = await persist({
          environmentId: target.environmentId,
          input: { patch },
        });
        return result._tag === "Success";
      }}
      onFailed={(machines) =>
        toastManager.add({
          type: "error",
          title: gt`Could not save on ${{ machines: machines.join(", ") }}.`,
        })
      }
    />
  );
}

/** The rows without their data source. `serverScoped` follows the page's machine and permissions. */
export function IdleThreadSettings(props: {
  readonly serverScoped: boolean;
  readonly machine: IdleThreadMachineTarget;
  /** `machine` shows a change its server has not confirmed, which may still be refused. */
  readonly unsaved: boolean;
  readonly others: ReadonlyArray<IdleThreadMachineTarget>;
  readonly canWrite: boolean;
  readonly onSave: (patch: ServerSettingsPatch, onFailed?: () => void) => void;
  readonly onSaveElsewhere: (
    target: IdleThreadMachineTarget,
    patch: ServerSettingsPatch,
  ) => Promise<boolean>;
  readonly onFailed: (machines: ReadonlyArray<string>) => void;
}) {
  const gt = useGT();
  const messages = useMessages();
  const setting = useSearchableSetting();
  const { machine, canWrite } = props;
  const state = idleThreadState(machine);
  // Servers without machine policies have one mode, for Claude only and without numbers.
  const hasPolicy = machine.capabilities?.machineIdlePolicy === true;
  const canReturn = idleThreadModePatch(machine, "onReturn") !== null;
  const upstream = gt`When to compact an idle Claude thread over 200,000 tokens: after you return, just before its prompt cache expires, or never. Each Claude provider can override this.`;
  const description = {
    beforeCacheExpires: hasPolicy
      ? gt`Compact a large idle thread once, shortly before its prompt cache should expire. Works with Claude, Codex and Antigravity.`
      : upstream,
    onReturn: hasPolicy
      ? gt`Offer to compact a large idle Claude thread when you come back to it.`
      : upstream,
    off: gt`Never compact an idle thread automatically.`,
    legacy: gt`Older settings still apply on this machine, for some threads or only for Claude. Choose again to replace them. If “Never” is unavailable, change the Claude account’s own setting first.`,
    warm: gt`“Keep warm” is being removed. Choose another setting.`,
  }[state];
  const label = (value: string | null) =>
    MODES.some((mode) => mode === value)
      ? idleCompactionModeLabel(value as IdleCompactionMode, messages)
      : state === "warm"
        ? gt`Keep warm`
        : gt`Older settings`;
  return (
    <>
      <SettingsRow
        {...setting("compact-idle-threads")}
        serverScoped={props.serverScoped}
        settingKeys={hasPolicy ? ["machineIdlePolicy"] : ["idleCompaction", "compactIdleThreads"]}
        description={description}
        status={
          canReturn ? undefined : gt`Update T3 Code on this machine to use “When you return”.`
        }
        control={
          <Select
            disabled={!canWrite}
            value={state === "legacy" || state === "warm" ? null : state}
            onValueChange={(value) => {
              const mode = MODES.find((candidate) => candidate === value);
              const patch = mode === undefined ? null : idleThreadModePatch(machine, mode);
              if (patch !== null) props.onSave(patch);
            }}
          >
            <SelectTrigger
              size="sm"
              className="w-full sm:w-56"
              aria-label={gt`Compact idle threads`}
            >
              <SelectValue>{label}</SelectValue>
            </SelectTrigger>
            <SelectPopup align="end" alignItemWithTrigger={false}>
              {MODES.map((mode) => (
                <SelectItem
                  hideIndicator
                  key={mode}
                  value={mode}
                  disabled={idleThreadModePatch(machine, mode) === null}
                >
                  {idleCompactionModeLabel(mode, messages)}
                </SelectItem>
              ))}
            </SelectPopup>
          </Select>
        }
      />
      {hasPolicy && props.others.length > 0 && state !== "legacy" && state !== "warm" ? (
        <OtherMachinesRow {...props} />
      ) : null}
      {hasPolicy && state === "beforeCacheExpires" ? (
        <AdvancedSettings targetIds={[]}>
          {idleThreadProviderRows(machine.capabilities).map(({ driver, label: provider }) => (
            <IdleProviderRow
              key={driver}
              serverScoped={props.serverScoped}
              driver={driver}
              provider={provider}
              machine={machine}
              canWrite={canWrite}
              onSave={props.onSave}
            />
          ))}
        </AdvancedSettings>
      ) : null}
    </>
  );
}

/** The Providers page edits one machine; this copies its mode and numbers to the rest. */
function OtherMachinesRow({
  machine,
  unsaved,
  others,
  onSaveElsewhere,
  onFailed,
}: Parameters<typeof IdleThreadSettings>[0]) {
  const gt = useGT();
  const [saving, setSaving] = useState(false);
  const copyTargets = others.filter((other) => shouldCopyIdleThreadSettings(machine, other));
  const mismatched = others.filter((other) => !sameIdleThreadSettings(machine, other));
  const withoutOrchestrator = others.filter((other) =>
    cannotCopyOrchestratorIdleSetting(machine, other),
  );
  // Upstream servers take the mode, for Claude only and without the numbers.
  const claudeOnly = others.filter(
    (other) =>
      other.capabilities?.machineIdlePolicy !== true && !withoutOrchestrator.includes(other),
  );
  const applyEverywhere = async () => {
    setSaving(true);
    const failed = await Promise.all(
      copyTargets.map(async (other) => {
        const patch = copyIdleThreadSettingsPatch(machine, other);
        return patch !== null && (await onSaveElsewhere(other, patch)) ? [] : [other.label];
      }),
    ).finally(() => setSaving(false));
    if (failed.flat().length > 0) onFailed(failed.flat());
  };
  const status = [
    claudeOnly.length > 0 && idleThreadState(machine) === "beforeCacheExpires"
      ? gt`On ${{ machines: claudeOnly.map((other) => other.label).join(", ") }}, this only covers Claude and your numbers do not apply.`
      : null,
    withoutOrchestrator.length > 0
      ? gt`Skipped ${{ machines: withoutOrchestrator.map((other) => other.label).join(", ") }}: update T3 Code to copy the ${{ provider: ANTIGRAVITY_ORCHESTRATOR_LABEL }} setting.`
      : null,
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <SettingsRow
      title={gt`Other connected machines`}
      description={
        mismatched.length === 0
          ? gt`All of them use these settings.`
          : gt`Different on ${{ machines: mismatched.map((other) => other.label).join(", ") }}.`
      }
      status={status || undefined}
      control={
        <Button
          size="sm"
          variant="outline"
          disabled={saving || unsaved || copyTargets.length === 0}
          onClick={() => void applyEverywhere()}
        >
          {gt`Use on all machines`}
        </Button>
      }
    />
  );
}

function IdleProviderRow({
  serverScoped,
  driver,
  provider,
  machine,
  canWrite,
  onSave,
}: {
  readonly serverScoped: boolean;
  readonly driver: IdleThreadProvider | "antigravityOrchestrator";
  readonly provider: string;
  readonly machine: IdleThreadMachine;
  readonly canWrite: boolean;
  readonly onSave: (patch: ServerSettingsPatch, onFailed?: () => void) => void;
}) {
  const gt = useGT();
  const policy = machineIdlePolicy(machine.settings);
  const custom = driver === "antigravityOrchestrator";
  const defaults = IDLE_THREAD_DEFAULTS[custom ? "antigravity" : driver];
  const current = policy[driver];
  const limits = typeof current === "object" ? current : null;
  const mode = orchestratorIdleMode(policy);
  const modeLabels = { default: gt`Use default`, custom: gt`Custom`, off: gt`Off` };
  const save = (values: Partial<typeof defaults>, onFailed?: () => void) => {
    const patch = { machineIdlePolicy: { [driver]: values } };
    if (onFailed === undefined) onSave(patch);
    else onSave(patch, onFailed);
  };
  return (
    <SettingsRow
      serverScoped={serverScoped}
      managedPaths={[`machineIdlePolicy.${driver}`]}
      title={provider}
      description={
        driver === "claudeAgent"
          ? gt`Compacts at the latest two minutes before its cache expires.`
          : gt`It does not report when its cache expires, so the time is an estimate.`
      }
      resetAction={
        !custom &&
        limits !== null &&
        (limits.idleMinutes !== defaults.idleMinutes ||
          limits.minContextTokens !== defaults.minContextTokens) ? (
          <SettingResetButton
            ariaLabel={gt`Reset ${{ title: provider }} to default`}
            onClick={() => save(defaults)}
          />
        ) : null
      }
      control={
        <div className="grid justify-items-stretch gap-2">
          {custom ? (
            <Select
              disabled={!canWrite}
              value={mode}
              onValueChange={(value) => {
                const next = ORCHESTRATOR_IDLE_MODES.find((entry) => entry === value);
                if (next !== undefined && next !== mode) onSave(orchestratorIdleModePatch(next));
              }}
            >
              <SelectTrigger size="sm" aria-label={provider}>
                <SelectValue>{modeLabels[mode]}</SelectValue>
              </SelectTrigger>
              <SelectPopup align="end" alignItemWithTrigger={false}>
                {ORCHESTRATOR_IDLE_MODES.map((value) => (
                  <SelectItem key={value} value={value}>
                    {modeLabels[value]}
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
          ) : null}
          {limits === null ? null : (
            <div className="grid gap-2 sm:grid-flow-col">
              <IdleNumber
                label={gt`Idle time (min)`}
                provider={provider}
                value={limits.idleMinutes}
                max={MAX_IDLE_MINUTES[custom ? "antigravity" : driver]}
                disabled={!canWrite}
                onSave={(idleMinutes, onFailed) => save({ idleMinutes }, onFailed)}
              />
              <IdleNumber
                label={gt`Minimum context (k tokens)`}
                provider={provider}
                value={limits.minContextTokens / 1_000}
                max={10_000}
                disabled={!canWrite}
                onSave={(value, onFailed) => save({ minContextTokens: value * 1_000 }, onFailed)}
              />
            </div>
          )}
        </div>
      }
    />
  );
}

function IdleNumber(props: {
  readonly label: string;
  readonly provider: string;
  readonly value: number;
  readonly max: number;
  readonly disabled: boolean;
  readonly onSave: (value: number, onFailed: () => void) => void;
}) {
  const gt = useGT();
  return (
    <label className="grid gap-1 text-xs text-muted-foreground">
      {props.label}
      <Input
        key={props.value}
        type="number"
        min={1}
        max={props.max}
        step={1}
        defaultValue={props.value}
        aria-label={gt`${{ provider: props.provider }} · ${{ setting: props.label }}`}
        disabled={props.disabled}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
        onBlur={({ currentTarget: input }) => {
          const value = input.valueAsNumber;
          if (!Number.isInteger(value) || value < 1 || value > props.max) {
            input.value = String(props.value);
            return;
          }
          if (value !== props.value)
            props.onSave(value, () => {
              if (input.valueAsNumber === value) input.value = String(props.value);
            });
        }}
      />
    </label>
  );
}
