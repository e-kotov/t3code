import { mSource, msg, useMessages, type M } from "gt-react-native";
import { useMemo, useSyncExternalStore } from "react";
import type { SnoozePresetSetting } from "@t3tools/contracts/settings";
import * as SecureStore from "expo-secure-store";
import {
  resolveCustomSnooze as resolveUpstreamCustomSnooze,
  resolveSnoozePresets,
  type CustomSnoozeInput,
  type SnoozePreset,
} from "@t3tools/client-runtime/state/thread-settled";
import {
  createRecentCustomSnoozeStore,
  recentCustomSnoozes,
} from "@t3tools/shared/recentCustomSnoozes";
import { resolveThreadListSnoozeMenuSelection as resolveUpstreamSelection } from "@t3tools/client-runtime/state/thread-list";

const history = createRecentCustomSnoozeStore({
  getItem: SecureStore.getItemAsync,
  setItem: SecureStore.setItemAsync,
});
type Choice = Omit<SnoozePreset, "id"> & { readonly id: string };

export function resolveCustomSnooze(input: CustomSnoozeInput, now: Date) {
  const result = resolveUpstreamCustomSnooze(input, now);
  if (result && input.mode === "date") void history.remember(result, now);
  return result;
}

/** The presets as of `minute`, then the user's recent custom times. */
export function snoozeChoices(
  minute: string,
  presets: ReadonlyArray<SnoozePresetSetting> | undefined,
  m: M,
  stored = history.getSnapshot(),
  resolved?: ReadonlyArray<SnoozePreset>,
): ReadonlyArray<Choice> {
  const now = new Date(minute);
  return [
    ...(resolved ?? resolveSnoozePresets(now, presets ? { presets } : {}, m)),
    ...recentCustomSnoozes(stored, now).map((snoozedUntil) => ({
      id: `recent:${snoozedUntil}`,
      label: m(msg`Recent: ${{ value1: new Date(snoozedUntil).toLocaleDateString() }}`),
      whenLabel: new Date(snoozedUntil).toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit",
      }),
      snoozedUntil,
    })),
  ];
}

export function useSnoozePresets(
  enabled: boolean,
  minute: string,
  presets?: ReadonlyArray<SnoozePresetSetting>,
  resolved?: ReadonlyArray<SnoozePreset>,
): ReadonlyArray<Choice> {
  const m = useMessages();
  const stored = useSyncExternalStore(history.subscribe, history.getSnapshot, history.getSnapshot);
  return useMemo(
    () => (enabled ? snoozeChoices(minute, presets, m, stored, resolved) : []),
    [enabled, stored, minute, presets, resolved, m],
  );
}

export function resolveThreadListSnoozeMenuSelection(
  input: {
    readonly event: string;
    readonly displayedPresets: ReadonlyArray<Choice>;
    readonly now: Date;
    readonly presets?: ReadonlyArray<SnoozePresetSetting>;
  },
  m: M = mSource,
) {
  if (input.event.startsWith("snooze:recent:")) {
    const preset = input.displayedPresets.find((choice) => input.event === `snooze:${choice.id}`);
    if (!preset || Date.parse(preset.snoozedUntil) <= input.now.getTime())
      return { _tag: "expired" } as const;
    void history.remember(preset.snoozedUntil, input.now);
    return { _tag: "selected", preset } as const;
  }
  return resolveUpstreamSelection({
    ...input,
    presets: input.presets,
    displayedPresets: input.displayedPresets.filter(
      (choice): choice is SnoozePreset => !choice.id.startsWith("recent:"),
    ),
    resolve: m,
  });
}
