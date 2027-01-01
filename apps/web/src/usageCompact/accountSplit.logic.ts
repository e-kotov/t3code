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

import { positiveQuotaRemainder } from "./quotaDisplay";

export interface AccountSegment {
  readonly account: LimitAccount;
  readonly remaining: number | null;
  readonly timeLeft: number | null;
  readonly resetAt: number | null;
  readonly weight: number;
  readonly blockedBy?: string;
  readonly positiveRemainder?: true;
  readonly reportedPositiveRemainder?: true;
  readonly shortReadingExpired?: true;
  readonly blockedUntil?: number | null;
  readonly reportedRemaining?: number;
  readonly reportedResetAt?: number | null;
}

/** How much per-account text fits under a bar in one popup column. */
export type AccountSplitDetail = "none" | "full" | "lowest";

/** One segment per pool account, in the pool's account order so columns line up across rows. */
export function accountSegments(window: LimitPoolWindow, now: number): AccountSegment[] {
  const allAccounts = window.columns.map(({ account }) => account);
  const contributing = window.currentMembers.length > 0 ? window.currentMembers : window.members;
  const contributingAccounts = contributing.map(({ account }) => account);
  const contributingWeights = limitPlanWeights(contributingAccounts, window.kind);
  const weights =
    contributingWeights ??
    (contributingAccounts.length < 2 ? limitPlanWeights(allAccounts, window.kind) : null);
  return window.columns.map((member) => {
    const { account, window: effective } = member;
    const weight =
      weights?.get(account) ??
      (weights
        ? (limitPlanWeights([...contributingAccounts, account], window.kind)?.get(account) ?? 1)
        : 1);
    if (!effective) return { account, remaining: null, timeLeft: null, resetAt: null, weight };
    const at = effective.resetsAt === undefined ? Number.NaN : Date.parse(effective.resetsAt);
    const resetAt = Number.isFinite(at) && at > now ? at : null;
    return {
      account,
      remaining: Math.max(0, Math.min(100, remainingPercent(effective))),
      timeLeft: resetAt === null ? null : paceRemainingPercent(effective, now),
      resetAt,
      weight,
      ...(positiveQuotaRemainder(effective) ? { positiveRemainder: true as const } : {}),
      ...(member.blockedBy
        ? {
            blockedBy: member.blockedBy.label,
            ...(positiveQuotaRemainder(member.reported)
              ? { reportedPositiveRemainder: true as const }
              : {}),
            ...(member.shortReadingExpired ? { shortReadingExpired: true as const } : {}),
            blockedUntil: member.blockedBy.resetsAt ? Date.parse(member.blockedBy.resetsAt) : null,
            reportedRemaining: remainingPercent(member.reported),
            reportedResetAt:
              member.reported.resetsAt && Date.parse(member.reported.resetsAt) > now
                ? Date.parse(member.reported.resetsAt)
                : null,
          }
        : {}),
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
  if (segments.length === 1 && segments[0]?.blockedBy) return "full";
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

/** Index of the account resetting earliest (ties favor lower remaining quota), or -1 if none. */
export function soonestResetIndex(segments: readonly AccountSegment[]): number {
  let bestIndex = -1;
  let bestAt = Infinity;
  let bestRemaining = Infinity;
  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index];
    const resetAt = segment?.resetAt ?? null;
    if (resetAt === null) continue;
    const remaining = segment?.remaining ?? Infinity;
    if (resetAt < bestAt || (resetAt === bestAt && remaining < bestRemaining)) {
      bestAt = resetAt;
      bestRemaining = remaining;
      bestIndex = index;
    }
  }
  return bestIndex;
}

/** Returns the earliest-resetting account when it resets strictly sooner than the lowest one. */
export function earlierResetSegment(
  segments: readonly AccountSegment[],
  lowest: AccountSegment | null,
): AccountSegment | null {
  if (!lowest) return null;
  const index = soonestResetIndex(segments);
  const soonest = index < 0 ? null : (segments[index] ?? null);
  if (!soonest || soonest.resetAt === null) return null;
  if (lowest.resetAt !== null && soonest.resetAt >= lowest.resetAt) return null;
  return soonest;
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
