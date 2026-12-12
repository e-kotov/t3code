import { sha256 } from "@noble/hashes/sha2";
import type { ServerProvider, ServerProviderUsageLimits } from "@t3tools/contracts";

interface FingerprintedReport {
  readonly driver: ServerProvider["driver"];
  readonly email?: string | undefined;
  readonly usageLimits?: ServerProviderUsageLimits | undefined;
}

// The fork's Antigravity quota fingerprint is this hash of the address of the reading's own sign-in.
const EMAIL_FINGERPRINT_PREFIX = "antigravity-google-email:";

export function forkEmailFingerprint(email: string): string {
  const digest = sha256(new TextEncoder().encode(email.trim().toLowerCase()));
  const hex = Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${EMAIL_FINGERPRINT_PREFIX}${hex}`;
}

/**
 * Names an email-fingerprinted reading by the address that hashes to its fingerprint, from any
 * report, so a machine without a stamped address joins that account. A stamped address that does
 * not hash to the reading's fingerprint belongs to a later sign-in and is not trusted.
 */
export function forkFingerprintEmailResolver(reports: Iterable<FingerprintedReport>) {
  const emailByFingerprint = new Map<string, string>();
  for (const report of reports) {
    const email = report.driver === "antigravity" ? report.email?.trim() : undefined;
    if (email) emailByFingerprint.set(forkEmailFingerprint(email), email);
  }
  return (report: FingerprintedReport): string | undefined => {
    const fingerprint = report.usageLimits?.credentialFingerprint;
    if (!fingerprint?.startsWith(EMAIL_FINGERPRINT_PREFIX)) return report.email;
    // Unmatched, the reading keeps its own fingerprint as its identity.
    return emailByFingerprint.get(fingerprint);
  };
}
