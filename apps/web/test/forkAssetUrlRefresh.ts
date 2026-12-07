import { useSyncExternalStore } from "react";

// The browser fixture changes a fake asset URL outside React. Notify the consumer
// just as the real asset query atom does when a new URL finishes minting.
let revision = 0;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useForkAssetUrlRefresh() {
  useSyncExternalStore(subscribe, () => revision);
}

export function resolveForkAssetUrlRefresh() {
  revision += 1;
  for (const listener of listeners) listener();
}
