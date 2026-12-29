import { sha256 } from "@noble/hashes/sha2";
import type { ServerProviderUsageLimits } from "@t3tools/contracts/providerUsageLimits";
import type { ServerProvider } from "@t3tools/contracts/server";

interface AccountReport {
  readonly driver: ServerProvider["driver"];
  readonly email?: string | undefined;
  readonly usageLimits?: ServerProviderUsageLimits | undefined;
}

// The fork's Antigravity quota fingerprint is this hash of the address of the reading's own sign-in.
const EMAIL_FINGERPRINT_PREFIX = "antigravity-google-email:";

const sha256Hex = (text: string) =>
  Array.from(sha256(new TextEncoder().encode(text)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");

export function forkEmailFingerprint(email: string): string {
  return `${EMAIL_FINGERPRINT_PREFIX}${sha256Hex(email.trim().toLowerCase())}`;
}

const readingFingerprint = (limits: ServerProviderUsageLimits | undefined) => {
  const fingerprint = limits?.credentialFingerprint;
  return fingerprint?.startsWith(EMAIL_FINGERPRINT_PREFIX) ? fingerprint : undefined;
};

/**
 * Antigravity accounts are keyed by the address hash, so a reading without a stamped address
 * joins its account. A reading's own fingerprint wins over its stamped address, which after a
 * sign-in switch can name the new account while the cached quota still belongs to the old one.
 */
export function forkAccountKey(
  driver: ServerProvider["driver"],
  email: string | undefined,
  limits?: ServerProviderUsageLimits,
): string | undefined {
  const fingerprint = readingFingerprint(limits);
  if (fingerprint) return `${driver}:credential:${fingerprint}`;
  const address = driver === "antigravity" ? email?.trim() : undefined;
  return address ? `${driver}:credential:${forkEmailFingerprint(address)}` : undefined;
}

/** The stamped address, unless it is not the address of the reading's own sign-in. */
export function forkVerifiedEmail(report: AccountReport): string | undefined {
  const fingerprint = readingFingerprint(report.usageLimits);
  if (!fingerprint || !report.email?.trim()) return report.email;
  return forkEmailFingerprint(report.email) === fingerprint ? report.email : undefined;
}

export const forkVerifiedEmailField = (report: AccountReport) => {
  const email = forkVerifiedEmail(report);
  return email ? { email } : {};
};

/**
 * A stable hash of the account and workspace a reading belongs to, safe to store with a thread.
 * Undefined when nothing identifies the account, or its address and reading name different ones.
 */
export function forkQuotaAccountId(
  report: AccountReport & { readonly workspaceId?: string | undefined },
): string | undefined {
  const { driver, usageLimits, workspaceId } = report;
  const email = report.email?.trim().toLowerCase();
  if (email && !forkVerifiedEmail(report)) return undefined;
  const account =
    forkAccountKey(driver, email, usageLimits) ?? (email || usageLimits?.credentialFingerprint);
  return account || workspaceId
    ? sha256Hex(JSON.stringify([driver, account ?? null, workspaceId ?? null]))
    : undefined;
}
