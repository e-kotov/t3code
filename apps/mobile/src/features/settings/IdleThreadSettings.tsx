import type { EnvironmentId, IdleCompactionMode, ServerSettingsPatch } from "@t3tools/contracts";
import { idleCompactionModeLabel } from "@t3tools/client-runtime/contract-labels";
import {
  claudeAccountPreventsNever,
  copyIdleThreadSettingsPatch,
  IDLE_THREAD_DEFAULTS,
  IDLE_THREAD_PROVIDERS,
  idleThreadModePatch,
  idleThreadState,
  MAX_IDLE_MINUTES,
  machineIdlePolicy,
  sameIdleThreadSettings,
  type IdleThreadMachine,
} from "@t3tools/shared/threadCachePolicy";
import { useGT, useMessages } from "gt-react-native";
import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { AppText as Text } from "../../components/ui/AppText";
import { ListChoiceRow } from "../../components/ui/ListChoiceRow";
import { usePendingSaves } from "./usePendingSaves";

const MODES = [
  "onReturn",
  "beforeCacheExpires",
  "off",
] as const satisfies ReadonlyArray<IdleCompactionMode>;

export interface IdleThreadMachineTarget extends IdleThreadMachine {
  readonly environmentId: EnvironmentId;
  readonly label: string;
}

/** The controls without their data source. `onSave` resolves to whether the machine saved it. */
export function IdleThreadSettings({
  machine,
  others,
  canWrite,
  onSave,
}: {
  readonly machine: IdleThreadMachineTarget;
  readonly others: ReadonlyArray<IdleThreadMachineTarget>;
  readonly canWrite: boolean;
  readonly onSave: (environmentId: EnvironmentId, patch: ServerSettingsPatch) => Promise<boolean>;
}) {
  const gt = useGT();
  const messages = useMessages();
  const [advanced, setAdvanced] = useState(false);
  const { saving, track } = usePendingSaves();
  const [failed, setFailed] = useState<ReadonlyArray<string>>([]);
  const state = idleThreadState(machine);
  // Upstream servers have one mode, for Claude only and without numbers.
  const hasPolicy = machine.capabilities?.machineIdlePolicy === true;
  const policy = machineIdlePolicy(machine.settings);
  // Copying waits for this, so a change this machine refuses never reaches the others.
  const save = async (patch: ServerSettingsPatch) =>
    canWrite && track(onSave(machine.environmentId, patch));
  const different = others.filter((other) => !sameIdleThreadSettings(machine, other));
  const claudeOnly = others.filter((other) => other.capabilities?.machineIdlePolicy !== true);
  const applyEverywhere = async () => {
    const outcomes = await Promise.all(
      different.map(async (other) => {
        const patch = copyIdleThreadSettingsPatch(machine, other);
        return patch !== null && (await track(onSave(other.environmentId, patch)))
          ? []
          : [other.label];
      }),
    );
    setFailed(outcomes.flat());
  };
  const accountNotice = claudeAccountPreventsNever(machine)
    ? gt`A Claude account on this machine has its own idle setting and keeps it. To use “Never”, change that account’s setting first.`
    : undefined;
  const description = {
    beforeCacheExpires: hasPolicy
      ? gt`Compact a large idle thread once, shortly before its prompt cache should expire. Works with Claude, Codex and Antigravity.`
      : gt`Compact a large idle Claude thread once, shortly before its prompt cache should expire.`,
    onReturn: gt`Offer to compact a large idle Claude thread when you come back to it.`,
    off: gt`Never compact an idle thread automatically.`,
    legacy:
      accountNotice ??
      gt`Older settings still apply on this machine, for some threads or only for Claude. Choose again to replace them.`,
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
        {accountNotice === undefined || state === "legacy" ? null : (
          <Text className="text-sm text-foreground-muted">{accountNotice}</Text>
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
      {hasPolicy && others.length > 0 && state !== "legacy" && state !== "warm" ? (
        <View className="gap-2 border-t border-border p-4">
          <Text className="text-sm text-foreground-muted">
            {failed.length > 0
              ? gt`Could not save on ${{ machines: failed.join(", ") }}.`
              : different.length === 0
                ? gt`Your other connected machines use these settings too.`
                : gt`Different on ${{ machines: different.map((other) => other.label).join(", ") }}.`}
          </Text>
          {state === "beforeCacheExpires" && claudeOnly.length > 0 ? (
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
