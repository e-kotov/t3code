export function safePrivatePasteAlias(
  name: string,
  values: readonly string[],
  validReferenceName: (name: string) => boolean,
): string {
  const lower = name.toLowerCase();
  return !validReferenceName(name) || values.some((value) => lower.includes(value.toLowerCase()))
    ? "API_KEY"
    : name;
}

export function securePasteStillCurrent(input: {
  readonly pending: boolean;
  readonly ownsDraft: boolean;
  readonly sameOwner: boolean;
  readonly samePage: boolean;
  readonly capturedReset: number;
  readonly currentReset: number;
  readonly previous: string;
  readonly current: string;
}): boolean {
  return (
    input.pending &&
    input.ownsDraft &&
    input.sameOwner &&
    input.samePage &&
    input.capturedReset === input.currentReset &&
    input.previous === input.current
  );
}

// Only the explicit ordinary-paste action uses this transaction. Closing or replacing a dialog
// ends the request without ever invoking its raw draft/attachment writer.
export function approveOrdinaryPaste(
  current: () => boolean,
  close: () => void,
  write: () => void,
): void {
  const valid = current();
  close();
  if (valid) write();
}
