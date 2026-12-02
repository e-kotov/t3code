import { mFallback, msg, type M } from "gt-i18n";

import type { EnvironmentConnectionPhase } from "./presentation.ts";

/** A healthy machine needs no extra decoration in the conversation list. */
export function machineGroupConnectionStatus(
  label: string,
  phase: EnvironmentConnectionPhase | undefined,
  resolve: M = mFallback,
) {
  switch (phase) {
    case "connecting":
      return { label: resolve(msg`${{ label }} is connecting`), pulse: true };
    case "reconnecting":
      return { label: resolve(msg`${{ label }} is reconnecting`), pulse: true };
    case "offline":
      return { label: resolve(msg`${{ label }} is offline`), pulse: false };
    case "error":
      return { label: resolve(msg`Connection to ${{ label }} failed`), pulse: false };
    case "unsupported":
      return {
        label: resolve(msg`${{ label }} requires a compatible client`),
        pulse: false,
      };
    case "available":
      return { label: resolve(msg`${{ label }} is not connected`), pulse: false };
    case "connected":
    case undefined:
      return null;
  }
}
