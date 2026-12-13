import { useSyncExternalStore } from "react";

import { currentAppState, onAppStateChange } from "../../platform/deviceSignals.ts";
import { deviceNative } from "./deviceNative.ts";
import { makeUtilitiesController, utilitiesView } from "./utilitiesController.ts";

export const utilitiesController = makeUtilitiesController(deviceNative(), {
  appActive: () => currentAppState() === "active",
  onAppActive: (listener) =>
    onAppStateChange((state) => {
      if (state === "active") listener();
    }),
  now: () => Date.now(),
});

export function useDeviceUtilities() {
  return utilitiesView(
    useSyncExternalStore(utilitiesController.subscribe, utilitiesController.getState),
  );
}

/** Semantic indicator colours, as in apps/mobile's Utilities dashboard. */
export function utilityColor(status: string, dark: boolean) {
  if (status === "healthy") return dark ? "#7cdaa1" : "#18723c";
  if (status === "down") return dark ? "#ff969c" : "#bb3038";
  if (status === "mixed" || status === "warning") return dark ? "#f3b269" : "#a85800";
  return dark ? "#afafaf" : "#656565";
}
