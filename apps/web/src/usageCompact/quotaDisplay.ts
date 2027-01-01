export const desktopQuotaDisplayOptions = { honorLongGateAfterShortExpiry: true } as const;

export const positiveQuotaRemainder = (window: { readonly usedPercent: number }) =>
  Number.isFinite(window.usedPercent) && window.usedPercent > 99.5 && window.usedPercent < 100;

/** A rounded zero is not proof of exhaustion. Keep the numeric quota untouched. */
export function quotaPercentValue(remaining: number, positiveRemainder = false, showUsed = false) {
  const clamped = Math.max(0, Math.min(100, remaining));
  if (clamped === 0 && positiveRemainder) return showUsed ? ">99" : "<1";
  return String(showUsed ? 100 - clamped : clamped);
}

export function quotaPercentLabel(
  remaining: number | null,
  positiveRemainder = false,
  showUsed = false,
) {
  return remaining === null ? "?" : `${quotaPercentValue(remaining, positiveRemainder, showUsed)}%`;
}

export function positiveTightest(
  rows: readonly { readonly remainingPercent: number; readonly positiveRemainder?: boolean }[],
  remaining: number | null,
) {
  const zero = rows.filter((row) => row.remainingPercent === 0);
  return remaining === 0 && zero.length > 0 && zero.every((row) => row.positiveRemainder === true);
}

export function allQuotaMembersBlocked(window: {
  readonly members: readonly { readonly blockedBy?: unknown }[];
  readonly currentMembers: readonly { readonly blockedBy?: unknown }[];
}) {
  const members = window.currentMembers.length > 0 ? window.currentMembers : window.members;
  return members.length > 0 && members.every((member) => member.blockedBy !== undefined);
}
