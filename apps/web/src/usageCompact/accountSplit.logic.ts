import {
  normalizeProviderAccentColor,
  providerAccentForegroundColor,
  providerInstanceInitials,
} from "@t3tools/client-runtime/state/provider-instance-display";
import {
  limitPlanWeights,
  paceRemainingPercent,
  remainingPercent,
  type LimitAccount,
  type LimitPoolWindow,
} from "@t3tools/shared/usageLimits";

export interface AccountSegment {
  readonly account: LimitAccount;
  readonly remaining: number | null;
  readonly timeLeft: number | null;
  readonly resetAt: number | null;
  readonly weight: number;
}

/** How much per-account text fits under a bar in one popup column. */
export type AccountSplitDetail = "none" | "full" | "lowest";

/** One segment per pool account, in the pool's account order so columns line up across rows. */
export function accountSegments(window: LimitPoolWindow, now: number): AccountSegment[] {
  const weights = limitPlanWeights(
    window.columns.map(({ account }) => account),
    window.kind,
  );
  return window.columns.map(({ account, window: reported }) => {
    const weight = weights?.get(account) ?? 1;
    if (!reported) return { account, remaining: null, timeLeft: null, resetAt: null, weight };
    const at = reported.resetsAt === undefined ? Number.NaN : Date.parse(reported.resetsAt);
    const resetAt = Number.isFinite(at) && at > now ? at : null;
    return {
      account,
      remaining: Math.max(0, Math.min(100, remainingPercent(reported))),
      timeLeft: resetAt === null ? null : paceRemainingPercent(reported, now),
      resetAt,
      weight,
    };
  });
}

/** Scales split bar widths to plan weights while keeping tiny tiers legible. */
export function accountBarGridColumns(segments: readonly Pick<AccountSegment, "weight">[]): string {
  if (segments.length === 0) return "";
  return segments
    .map(({ weight }) => `minmax(14px, ${Number.isFinite(weight) && weight > 0 ? weight : 1}fr)`)
    .join(" ");
}

/** Up to three accounts always show their own row because pooled headers omit combined resets. */
export function accountSplitDetail(segments: readonly AccountSegment[]): AccountSplitDetail {
  if (segments.length < 2 || segments.every(({ remaining }) => remaining === null)) return "none";
  return segments.length <= 3 ? "full" : "lowest";
}

export function lowestSegment(segments: readonly AccountSegment[]): AccountSegment | null {
  let lowest: AccountSegment | null = null;
  for (const segment of segments) {
    if (segment.remaining === null) continue;
    if (
      !lowest ||
      segment.remaining < (lowest.remaining ?? 101) ||
      (segment.remaining === lowest.remaining &&
        (segment.resetAt ?? Infinity) < (lowest.resetAt ?? Infinity))
    ) {
      lowest = segment;
    }
  }
  return lowest;
}

/** Index of the account resetting earliest, or -1 when no account reports a future reset. */
export function soonestResetIndex(segments: readonly AccountSegment[]): number {
  let bestIndex = -1;
  let bestAt = Infinity;
  for (let index = 0; index < segments.length; index += 1) {
    const resetAt = segments[index]?.resetAt ?? null;
    if (resetAt !== null && resetAt < bestAt) {
      bestAt = resetAt;
      bestIndex = index;
    }
  }
  return bestIndex;
}

/** Formats a reset timestamp as short weekday and clock time (e.g. "Fri 23:49"). */
export function formatResetWeekdayTime(
  at: number,
  options: { readonly hour12?: boolean; readonly locale?: string; readonly timeZone?: string } = {},
): string {
  const { hour12, locale, timeZone } = options;
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone }).format(at);
  const time = new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    ...(hour12 === undefined ? {} : { hour12 }),
    timeZone,
  }).format(at);
  return `${weekday} ${time}`;
}

export function accountInitials(account: LimitAccount, position: number): string {
  if (account.displayName) return providerInstanceInitials(account.displayName);
  if (account.email) {
    const [local = "", domain = ""] = account.email.split("@");
    const initials = `${local[0] ?? ""}${domain[0] ?? ""}`.toUpperCase();
    if (initials) return initials;
  }
  return String(position + 1);
}

/** The account's provider accent colour, or a neutral fallback when none is set in Providers. */
export function accountColors(account: LimitAccount) {
  const accent = normalizeProviderAccentColor(account.accentColor);
  if (accent) {
    return { fill: accent, chip: accent, chipForeground: providerAccentForegroundColor(accent) };
  }
  return {
    fill: "var(--muted-foreground)",
    chip: "var(--muted)",
    chipForeground: "var(--muted-foreground)",
  };
}
