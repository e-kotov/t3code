import { useEffect, useSyncExternalStore } from "react";

import { currentAppState } from "../../platform/deviceSignals.ts";
import { t3Platform } from "../../platform/native.ts";
import { makeBuiltInTailnetController } from "./builtInTailnetController.ts";
import { deviceNative } from "./deviceNative.ts";

export const builtInTailnetController = makeBuiltInTailnetController(deviceNative(), {
  appActive: () => currentAppState() === "active",
  directNotificationsEnabled: () => t3Platform().androidDirectNotificationsEnabled(),
});

/** For `Connection.layerWithOptions`; undefined on iOS. */
export const builtInTailnet = builtInTailnetController.driver;

export function useBuiltInTailnet() {
  return useSyncExternalStore(
    builtInTailnetController.subscribe,
    builtInTailnetController.getSnapshot,
  );
}

/** Keeps the settings status fresh while a screen shows it. */
export function useBuiltInTailnetStatusPolling(active: boolean) {
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Poll the native node while its settings are visible.
  useEffect(() => {
    if (!active || !builtInTailnetController.isAvailable()) return;
    void builtInTailnetController.refreshStatus();
    const timer = setInterval(() => void builtInTailnetController.refreshStatus(), 2_000);
    return () => clearInterval(timer);
  }, [active]);
}
