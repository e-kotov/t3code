import type { ServerProvider, ServerProviderUsageLimits } from "@t3tools/contracts";

interface FingerprintedReport {
  readonly driver: ServerProvider["driver"];
  readonly email?: string | undefined;
  readonly usageLimits?: ServerProviderUsageLimits | undefined;
}

// The fork's Antigravity quota fingerprint hashes the Google address of the reading itself.
const EMAIL_FINGERPRINT_PREFIX = "antigravity-google-email:";

/**
 * Lends an address to reports that carry only an email fingerprint, so a machine whose health
 * check has not stamped the address still joins that account. Ambiguous pairings lend nothing.
 */
export function forkFingerprintEmailResolver(reports: Iterable<FingerprintedReport>) {
  const emailByFingerprint = new Map<string, string | null>();
  const fingerprintByEmail = new Map<string, string | null>();
  const pair = <V>(map: Map<string, V | null>, key: string, value: V) => {
    const known = map.get(key);
    map.set(key, known === undefined || known === value ? value : null);
  };
  for (const report of reports) {
    const fingerprint = report.usageLimits?.credentialFingerprint;
    const email = report.email?.trim().toLowerCase();
    if (!email || !fingerprint?.startsWith(EMAIL_FINGERPRINT_PREFIX)) continue;
    pair(emailByFingerprint, `${report.driver}\0${fingerprint}`, email);
    pair(fingerprintByEmail, `${report.driver}\0${email}`, fingerprint);
  }
  return (report: FingerprintedReport): string | undefined => {
    if (report.email?.trim()) return report.email;
    const fingerprint = report.usageLimits?.credentialFingerprint;
    if (!fingerprint?.startsWith(EMAIL_FINGERPRINT_PREFIX)) return report.email;
    const email = emailByFingerprint.get(`${report.driver}\0${fingerprint}`);
    return email && fingerprintByEmail.get(`${report.driver}\0${email}`) === fingerprint
      ? email
      : report.email;
  };
}
