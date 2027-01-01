import type {
  HttpQuotaAccount,
  ServerProviderUsageLimits,
  ServerProviderUsageWindow,
  UsageLimitSourceSnapshot,
} from "@t3tools/contracts/providerUsageLimits";

function currentReading(
  window: Pick<ServerProviderUsageWindow, "resetsAt">,
  cutoff: number,
): boolean {
  if (window.resetsAt === undefined) return true;
  const reset = Date.parse(window.resetsAt);
  return Number.isFinite(reset) && reset > cutoff;
}

export interface ForkQuotaDisplayOptions {
  readonly honorLongGateAfterShortExpiry?: boolean;
}

export function shortQuotaReadingExpired(
  window: Pick<ServerProviderUsageWindow, "resetsAt">,
  cutoff: number,
): boolean {
  const reset = window.resetsAt === undefined ? NaN : Date.parse(window.resetsAt);
  return Number.isFinite(reset) && reset <= cutoff;
}

function knownFutureReset(window: Pick<ServerProviderUsageWindow, "resetsAt">, cutoff: number) {
  return window.resetsAt !== undefined && currentReading(window, cutoff);
}

function sameScope(left: readonly string[] | undefined, right: readonly string[] | undefined) {
  if (left === undefined || right === undefined) return left === right;
  return (
    left.length === right.length &&
    left.every((value) => right.includes(value)) &&
    right.every((value) => left.includes(value))
  );
}

/** Explicit paired quota windows only. This describes display availability, not routing or billing. */
export function blockingQuotaWindow(
  driver: string,
  limits: ServerProviderUsageLimits,
  reported: ServerProviderUsageWindow,
  now: number,
  options?: ForkQuotaDisplayOptions,
): ServerProviderUsageWindow | undefined {
  const checkedAt = Date.parse(limits.checkedAt);
  // Clients display a minute clock; a reading within that minute is already current.
  const cutoff = Math.max(now, checkedAt);
  if (
    !Number.isFinite(checkedAt) ||
    !Number.isFinite(now) ||
    checkedAt > now + 60_000 ||
    limits.unavailable ||
    limits.needsUsageAccess ||
    reported.kind !== "session" ||
    (!currentReading(reported, cutoff) &&
      !(options?.honorLongGateAfterShortExpiry && shortQuotaReadingExpired(reported, cutoff)))
  ) {
    return undefined;
  }
  const longerIds =
    driver === "claudeAgent" && reported.id === "five_hour"
      ? ["seven_day"]
      : driver === "codex" && (reported.id === "primary" || reported.id === "secondary")
        ? [reported.id === "primary" ? "secondary" : "primary"]
        : driver === "antigravity" && reported.id === "gemini-5h"
          ? ["gemini-weekly"]
          : driver === "antigravity" && reported.id === "3p-5h"
            ? ["3p-weekly"]
            : driver === "opencode" && reported.id === "go_rolling"
              ? ["go_weekly", "go_monthly"]
              : [];
  const candidates = limits.windows.filter(
    (window) =>
      longerIds.includes(window.id) &&
      (window.kind === "weekly" || (window.id === "go_monthly" && window.kind === "monthly")) &&
      sameScope(window.modelIds, reported.modelIds) &&
      sameScope(window.providerIds, reported.providerIds),
  );
  if (new Set(candidates.map((window) => window.id)).size !== candidates.length) return undefined;
  return candidates
    .filter(
      (window) =>
        window.usedPercent >= 100 &&
        window.overageAllowed !== true &&
        knownFutureReset(window, cutoff),
    )
    .sort((left, right) => Date.parse(right.resetsAt!) - Date.parse(left.resetsAt!))[0];
}

/** The HTTP quota protocol has no model scopes. Recognize only the canonical hour/day pair. */
export function blockingHttpQuotaWindow(
  source: Pick<UsageLimitSourceSnapshot, "checkedAt" | "error">,
  account: typeof HttpQuotaAccount.Type,
  reported: (typeof HttpQuotaAccount.Type)["windows"][number],
  now: number,
  options?: ForkQuotaDisplayOptions,
) {
  const checkedAt = Date.parse(source.checkedAt);
  const cutoff = Math.max(now, checkedAt);
  const hours = account.windows.filter((window) => /^(hour|hourly)$/i.test(window.id));
  const days = account.windows.filter((window) => /^(day|daily)$/i.test(window.id));
  if (
    source.error ||
    !Number.isFinite(checkedAt) ||
    !Number.isFinite(now) ||
    checkedAt > now + 60_000 ||
    hours.length !== 1 ||
    hours[0] !== reported ||
    days.length !== 1 ||
    (!currentReading(reported, cutoff) &&
      !(options?.honorLongGateAfterShortExpiry && shortQuotaReadingExpired(reported, cutoff)))
  ) {
    return undefined;
  }
  const day = days[0]!;
  return day.usedPercent >= 100 && knownFutureReset(day, cutoff) ? day : undefined;
}
