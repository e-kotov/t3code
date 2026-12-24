import type { IdleCompactionMode } from "@t3tools/contracts/settings";

export const NITRO_IDLE_MODES = [
  "onReturn",
  "beforeCacheExpires",
  "off",
] as const satisfies ReadonlyArray<IdleCompactionMode>;

/** A whole number from 1 to `max`, as the idle-time and context fields accept, else null. */
export function parseIdleNumber(raw: string, max: number): number | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return value >= 1 && value <= max ? value : null;
}

export const IDLE_MINUTES_MAX = 720;
export const IDLE_CONTEXT_THOUSANDS_MAX = 10_000;
