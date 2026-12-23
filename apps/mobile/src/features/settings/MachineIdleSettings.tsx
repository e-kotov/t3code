import {
  AuthSettingsWriteScope,
  type EnvironmentId,
  type IdleCompactionMode,
  type ServerSettingsPatch,
} from "@t3tools/contracts";
import { idleCompactionModeLabel } from "@t3tools/client-runtime/contract-labels";
import {
  copyIdleThreadSettingsPatch,
  IDLE_THREAD_DEFAULTS,
  IDLE_THREAD_PROVIDERS,
  idleThreadModePatch,
  idleThreadState,
  MAX_IDLE_MINUTES,
  machineIdlePolicy,
  sameIdleThreadSettings,
} from "@t3tools/shared/threadCachePolicy";
import { useGT, useMessages } from "gt-react-native";
import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { AppText as Text } from "../../components/ui/AppText";
import { ListChoiceRow } from "../../components/ui/ListChoiceRow";
import { useEnvironments } from "../../state/environments";
import { serverEnvironment } from "../../state/server";
import { useEnvironmentScope } from "../../state/session";
import { useAtomCommand } from "../../state/use-atom-command";
import type { SettingsTarget } from "./settings-environment-filter";

const MODES = [
  "onReturn",
  "beforeCacheExpires",
  "off",
] as const satisfies ReadonlyArray<IdleCompactionMode>;

const idleMachine = ({ serverConfig }: Pick<SettingsTarget, "serverConfig">) => ({
  settings: serverConfig.settings,
  capabilities: serverConfig.environment.capabilities,
});

export function MachineIdleSettings({ environment }: { readonly environment: SettingsTarget }) {
  const gt = useGT();
  const messages = useMessages();
  const { environmentId, serverConfig } = environment;
  const canWrite = useEnvironmentScope(environmentId, AuthSettingsWriteScope);
  const { environments } = useEnvironments();
  const update = useAtomCommand(serverEnvironment.updateSettings, {
    label: "idle thread settings",
  });
  const [advanced, setAdvanced] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<ReadonlyArray<string>>([]);
  const machine = idleMachine(environment);
  const state = idleThreadState(machine);
  // Upstream servers have one mode, for Claude only and without numbers.
  const hasPolicy = machine.capabilities?.machineIdlePolicy === true;
  const policy = machineIdlePolicy(machine.settings);
  const saveOn = async (target: EnvironmentId, patch: ServerSettingsPatch) => {
    const outcome = await update({ environmentId: target, input: { patch } });
    return outcome._tag === "Success";
  };
  // Copying waits for this, so a change this machine refuses never reaches the others.
  const save = async (patch: ServerSettingsPatch) => {
    if (!canWrite) return false;
    setSaving(true);
    return saveOn(environmentId, patch).finally(() => setSaving(false));
  };
  const others = environments.filter(
    (entry): entry is SettingsTarget =>
      entry.environmentId !== environmentId &&
      entry.connection.phase === "connected" &&
      entry.serverConfig !== null,
  );
  const different = others.filter((other) => !sameIdleThreadSettings(machine, idleMachine(other)));
  const claudeOnly = others.filter(
    (other) => other.serverConfig.environment.capabilities?.machineIdlePolicy !== true,
  );
  const applyEverywhere = async () => {
    setSaving(true);
    const outcomes = await Promise.all(
      different.map(async (other) => {
        const patch = copyIdleThreadSettingsPatch(machine, idleMachine(other));
        return patch !== null && (await saveOn(other.environmentId, patch)) ? [] : [other.label];
      }),
    ).finally(() => setSaving(false));
    setFailed(outcomes.flat());
  };
  const description = {
    beforeCacheExpires: hasPolicy
      ? gt`Compact a large idle thread once, shortly before its prompt cache should expire. Works with Claude, Codex and Antigravity.`
      : gt`Compact a large idle Claude thread once, shortly before its prompt cache should expire.`,
    onReturn: gt`Offer to compact a large idle Claude thread when you come back to it.`,
    off: gt`Never compact an idle thread automatically.`,
    claudeOnly: gt`An older setting that only compacts Claude threads. Choose again to include Codex and Antigravity.`,
    warm: gt`“Keep warm” is being removed. Choose another setting.`,
  }[state];
  const canReturn = idleThreadModePatch(machine, "onReturn") !== null;
  return (
    <View>
      <View className="gap-1 p-4">
        <Text className="font-semibold">{gt`Compact idle threads`}</Text>
        <Text className="text-sm text-foreground-muted">{description}</Text>
        {canReturn ? null : (
          <Text className="text-sm text-foreground-muted">
            {gt`Update T3 Code on this machine to use “When you return”.`}
          </Text>
        )}
      </View>
      <View accessibilityRole="radiogroup">
        {MODES.map((mode) => (
          <ListChoiceRow
            key={mode}
            separated
            label={idleCompactionModeLabel(mode, messages)}
            selected={state === mode}
            disabled={!canWrite || idleThreadModePatch(machine, mode) === null}
            onPress={() => {
              const patch = idleThreadModePatch(machine, mode);
              if (patch !== null && state !== mode) void save(patch);
            }}
          />
        ))}
      </View>
      {others.length > 0 && state !== "claudeOnly" && state !== "warm" ? (
        <View className="gap-2 border-t border-border p-4">
          <Text className="text-sm text-foreground-muted">
            {failed.length > 0
              ? gt`Could not save on ${{ machines: failed.join(", ") }}.`
              : different.length === 0
                ? gt`Your other connected machines use these settings too.`
                : gt`Different on ${{ machines: different.map((other) => other.label).join(", ") }}.`}
          </Text>
          {hasPolicy && state === "beforeCacheExpires" && claudeOnly.length > 0 ? (
            <Text className="text-sm text-foreground-muted">
              {gt`On ${{ machines: claudeOnly.map((other) => other.label).join(", ") }}, this only covers Claude and your numbers do not apply.`}
            </Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: saving || different.length === 0 }}
            disabled={saving || different.length === 0}
            className="min-h-11 justify-center rounded-lg border border-border disabled:opacity-50"
            onPress={() => {
              void applyEverywhere();
            }}
          >
            <Text className="text-center">{gt`Use on all machines`}</Text>
          </Pressable>
        </View>
      ) : null}
      {hasPolicy && state === "beforeCacheExpires" ? (
        <View className="border-t border-border">
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: advanced }}
            className="min-h-11 justify-center px-4"
            onPress={() => setAdvanced((open) => !open)}
          >
            <Text className="text-foreground-muted">{gt`Advanced`}</Text>
          </Pressable>
          {advanced
            ? IDLE_THREAD_PROVIDERS.map(({ driver, label }) => {
                const { idleMinutes, minContextTokens } = policy[driver];
                const defaults = IDLE_THREAD_DEFAULTS[driver];
                return (
                  <View key={driver} className="gap-2 border-t border-border p-4">
                    <Text className="font-medium">{label}</Text>
                    <Text className="text-sm text-foreground-muted">
                      {driver === "claudeAgent"
                        ? gt`Compacts at the latest two minutes before its cache expires.`
                        : gt`It does not report when its cache expires, so the time is an estimate.`}
                    </Text>
                    <IdleNumber
                      key={`idle-${idleMinutes}`}
                      label={gt`Idle time (min)`}
                      provider={label}
                      value={idleMinutes}
                      max={MAX_IDLE_MINUTES[driver]}
                      editable={canWrite}
                      onSave={(value) =>
                        save({ machineIdlePolicy: { [driver]: { idleMinutes: value } } })
                      }
                    />
                    <IdleNumber
                      key={`context-${minContextTokens}`}
                      label={gt`Minimum context (k tokens)`}
                      provider={label}
                      value={minContextTokens / 1_000}
                      max={10_000}
                      editable={canWrite}
                      onSave={(value) =>
                        save({
                          machineIdlePolicy: { [driver]: { minContextTokens: value * 1_000 } },
                        })
                      }
                    />
                    {canWrite &&
                    (idleMinutes !== defaults.idleMinutes ||
                      minContextTokens !== defaults.minContextTokens) ? (
                      <Pressable
                        accessibilityRole="button"
                        className="min-h-11 justify-center"
                        onPress={() => {
                          void save({ machineIdlePolicy: { [driver]: defaults } });
                        }}
                      >
                        <Text className="text-primary-text">
                          {gt`Reset ${{ title: label }} to default`}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                );
              })
            : null}
        </View>
      ) : null}
    </View>
  );
}

function IdleNumber(props: {
  readonly label: string;
  readonly provider: string;
  readonly value: number;
  readonly max: number;
  readonly editable: boolean;
  readonly onSave: (value: number) => Promise<boolean>;
}) {
  const gt = useGT();
  const [draft, setDraft] = useState(String(props.value));
  return (
    <View className="flex-row items-center justify-between gap-2">
      <Text className="text-foreground-muted">{props.label}</Text>
      <TextInput
        accessibilityLabel={gt`${{ provider: props.provider }} · ${{ setting: props.label }}`}
        editable={props.editable}
        className="min-w-20 rounded-lg border border-border px-3 py-2 text-right text-foreground"
        keyboardType="number-pad"
        value={draft}
        onChangeText={setDraft}
        onEndEditing={({ nativeEvent }) => {
          const value = Number(nativeEvent.text);
          if (!Number.isInteger(value) || value < 1 || value > props.max) {
            setDraft(String(props.value));
            return;
          }
          setDraft(String(value));
          if (value !== props.value) {
            const restore = () =>
              setDraft((current) => (current === String(value) ? String(props.value) : current));
            void props.onSave(value).then((saved) => {
              if (!saved) restore();
            }, restore);
          }
        }}
      />
    </View>
  );
}
