/** The machine-level policy replaces only Claude's legacy per-account field. */
export function legacyProviderFieldAllowed(
  hideIdleCompaction: boolean,
  driverKind: string | undefined,
  key: string,
): boolean {
  return !hideIdleCompaction || driverKind !== "claudeAgent" || key !== "idleCompaction";
}
