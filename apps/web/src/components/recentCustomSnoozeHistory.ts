import { msg } from "gt-react";
import type { MessageResolver } from "~/i18n/messages";
import { mSource as m } from "gt-react";
import {
  resolveCustomSnooze as resolveUpstreamCustomSnooze,
  type CustomSnoozeInput,
  type SnoozePreset,
} from "@t3tools/client-runtime/state/thread-settled";
import {
  RECENT_CUSTOM_SNOOZES_KEY,
  recentCustomSnoozes,
} from "@t3tools/shared/recentCustomSnoozes";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { TimestampFormat } from "@t3tools/contracts/settings";
import {
  resolveSnoozePresets as resolveUpstreamPresets,
  pickSnoozePreset as pickUpstreamPreset,
} from "./Sidebar.snooze";
import { getFormattingLocale } from "../i18n/runtime";
import { formatShortTimestamp } from "../timestampFormat";

export type ForkSnoozePreset = Omit<SnoozePreset, "id"> & { readonly id: string };

function readHistory(now: Date) {
  try {
    return recentCustomSnoozes(
      JSON.parse(window.localStorage.getItem(RECENT_CUSTOM_SNOOZES_KEY) ?? "[]"),
      now,
    );
  } catch {
    return [];
  }
}

function remember(snoozedUntil: string, now: Date) {
  try {
    window.localStorage.setItem(
      RECENT_CUSTOM_SNOOZES_KEY,
      JSON.stringify(recentCustomSnoozes([snoozedUntil, ...readHistory(now)], now)),
    );
  } catch {
    /* An unavailable history must not prevent snoozing. */
  }
}

export function resolveCustomSnooze(input: CustomSnoozeInput, now: Date) {
  const result = resolveUpstreamCustomSnooze(input, now);
  if (result && input.mode === "date") remember(result, now);
  return result;
}

export function recentSnoozePresets(
  now: Date,
  timestampFormat: TimestampFormat,
  resolve: MessageResolver = m,
): ReadonlyArray<ForkSnoozePreset> {
  const locale = getFormattingLocale();
  return readHistory(now).map((snoozedUntil) => ({
    id: `recent:${snoozedUntil}`,
    label: resolve(
      msg`Recent: ${{
        date: new Date(snoozedUntil).toLocaleDateString(locale, {
          month: "short",
          day: "numeric",
          year: "numeric",
        }),
      }}`,
    ),
    whenLabel: formatShortTimestamp(snoozedUntil, timestampFormat, locale),
    snoozedUntil,
  }));
}

export function resolveSnoozePresets(
  now: Date,
  timestampFormat: TimestampFormat,
  environmentId: EnvironmentId,
  resolve: MessageResolver = m,
): ReadonlyArray<ForkSnoozePreset> {
  return [
    ...resolveUpstreamPresets(now, timestampFormat, environmentId, resolve),
    ...recentSnoozePresets(now, timestampFormat, resolve),
  ];
}

export function selectSnoozePreset(
  presets: ReadonlyArray<ForkSnoozePreset>,
  action: string,
  now = new Date(),
) {
  const choice = presets.find((candidate) => `snooze:${candidate.id}` === action);
  if (!choice || Date.parse(choice.snoozedUntil) <= now.getTime()) return undefined;
  if (choice.id.startsWith("recent:")) remember(choice.snoozedUntil, now);
  return choice;
}

export function pickSnoozePreset(
  shown: ReadonlyArray<ForkSnoozePreset>,
  id: string,
  timestampFormat: TimestampFormat,
  environmentId: EnvironmentId,
  resolve: MessageResolver = m,
) {
  return id.startsWith("recent:")
    ? selectSnoozePreset(shown, `snooze:${id}`)
    : pickUpstreamPreset(shown, id, timestampFormat, environmentId, resolve);
}
