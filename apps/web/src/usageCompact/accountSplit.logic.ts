import {
  normalizeProviderAccentColor,
  providerAccentForegroundColor,
  providerInstanceInitials,
} from "@t3tools/client-runtime/state/provider-instance-display";
import {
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
}

/** How much per-account text fits under a bar in one popup column. */
export type AccountSplitDetail = "none" | "full" | "short" | "lowest";

const AGREEING_SPREAD = 10;
const RESET_GAP_MS = 60 * 60 * 1000;
// The popup's warning threshold: below it, which account refills first decides what to use next.
const LOW_REMAINING = 25;

/** One segment per pool account, in the pool's account order so columns line up across rows. */
export function accountSegments(window: LimitPoolWindow, now: number): AccountSegment[] {
  return window.columns.map(({ account, window: reported }) => {
    if (!reported) return { account, remaining: null, timeLeft: null, resetAt: null };
    const at = reported.resetsAt === undefined ? Number.NaN : Date.parse(reported.resetsAt);
    const resetAt = Number.isFinite(at) && at > now ? at : null;
    return {
      account,
      remaining: Math.max(0, Math.min(100, remainingPercent(reported))),
      timeLeft: resetAt === null ? null : paceRemainingPercent(reported, now),
      resetAt,
    };
  });
}

/** Per-account labels appear when a reading is missing, levels differ, or low quota refills apart. */
export function accountSplitDetail(segments: readonly AccountSegment[]): AccountSplitDetail {
  const known = segments.flatMap(({ remaining }) => (remaining === null ? [] : [remaining]));
  const resets = segments.flatMap(({ resetAt }) => (resetAt === null ? [] : [resetAt]));
  const spread = (values: readonly number[]) =>
    values.length < 2 ? 0 : Math.max(...values) - Math.min(...values);
  const differs =
    known.length < segments.length ||
    spread(known) > AGREEING_SPREAD ||
    (spread(resets) > RESET_GAP_MS && Math.min(...known) <= LOW_REMAINING);
  if (segments.length < 2 || known.length === 0 || !differs) return "none";
  if (segments.length === 2) return "full";
  return segments.length === 3 ? "short" : "lowest";
}

export function lowestSegment(segments: readonly AccountSegment[]): AccountSegment | null {
  let lowest: AccountSegment | null = null;
  for (const segment of segments) {
    if (segment.remaining === null) continue;
    if (!lowest || segment.remaining < (lowest.remaining ?? 101)) lowest = segment;
  }
  return lowest;
}

/** Today's resets show only the time; later ones add the weekday, or show only it when short. */
export function formatAccountReset(
  at: number,
  now: number,
  short: boolean,
  options: { readonly hour12?: boolean; readonly locale?: string; readonly timeZone?: string } = {},
): string {
  const { hour12, locale, timeZone } = options;
  const day = new Intl.DateTimeFormat(locale, { dateStyle: "short", timeZone });
  const time = new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    ...(hour12 === undefined ? {} : { hour12 }),
    timeZone,
  }).format(at);
  if (day.format(at) === day.format(now)) return time;
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone }).format(at);
  return short ? weekday : `${weekday} ${time}`;
}

/** Weekday-only labels in short mode, unless that would make different resets read the same. */
export function accountResetLabels(
  segments: readonly AccountSegment[],
  now: number,
  short: boolean,
  options: Parameters<typeof formatAccountReset>[3] = {},
): Array<string | null> {
  const labels = (compact: boolean) =>
    segments.map(({ resetAt }) =>
      resetAt === null ? null : formatAccountReset(resetAt, now, compact, options),
    );
  if (!short) return labels(false);
  const compact = labels(true);
  const ambiguous = segments.some((segment, index) =>
    segments.some(
      (other, otherIndex) =>
        otherIndex !== index &&
        compact[index] !== null &&
        compact[otherIndex] === compact[index] &&
        other.resetAt !== segment.resetAt,
    ),
  );
  return ambiguous ? labels(false) : compact;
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

/** The account's own accent colour, or a stable hue from its identity when none is set. */
export function accountColors(account: LimitAccount) {
  const accent = normalizeProviderAccentColor(account.accentColor);
  if (accent) {
    return { fill: accent, chip: accent, chipForeground: providerAccentForegroundColor(accent) };
  }
  const identity = account.email ?? account.key;
  let hash = 0;
  for (let index = 0; index < identity.length; index += 1) {
    hash = (hash * 31 + identity.charCodeAt(index)) | 0;
  }
  const hue = Math.abs(hash) % 360;
  return {
    fill: `oklch(0.68 0.14 ${hue})`,
    chip: `oklch(0.85 0.08 ${hue})`,
    chipForeground: `oklch(0.35 0.1 ${hue})`,
  };
}
