import { createForkTrafficCounter } from "@t3tools/client-runtime/fork-socket-traffic";
import { isElectron } from "../env";

// The feature's desktop capability is isolated from other Electron-only app behavior.
export const forkDesktopTrafficAvailable = isElectron;

// One desktop renderer's lifetime. Reconnects contribute to the same counters.
export const forkTrafficCounter = createForkTrafficCounter(Date.now());
