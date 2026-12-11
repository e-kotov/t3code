import { CredentialStore } from "@t3tools/client-runtime/connection";
import { provideAtomRuntime } from "@t3tools/client-runtime/state/runtime";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { Platform } from "nitro-ui-core";
import { useSyncExternalStore } from "react";

import { connectionAtomRuntime } from "../../connection/runtime.ts";
import { currentAppState, onAppStateChange } from "../../platform/deviceSignals.ts";
import { t3Platform } from "../../platform/native.ts";
import { environmentCatalog } from "../../state/environments.ts";
import { appAtomRegistry } from "../../state/registry.ts";
import { directNotificationProfiles, directNotificationRoute } from "./directNotificationRoutes.ts";

const listeners = new Set<() => void>();
let snapshot = { enabled: false, subagentAlerts: false, status: "" };
let generation = 0;

function refreshSnapshot() {
  const native = t3Platform();
  const enabled = native.androidDirectNotificationsEnabled();
  const subagentAlerts = native.androidDirectSubagentAlertsEnabled();
  const status = native.androidDirectNotificationStatus();
  if (
    enabled === snapshot.enabled &&
    subagentAlerts === snapshot.subagentAlerts &&
    status === snapshot.status
  ) {
    return;
  }
  snapshot = { enabled, subagentAlerts, status };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAndroidDirectNotificationSettings() {
  return useSyncExternalStore(subscribe, () => snapshot);
}

async function updateRoutes() {
  const request = ++generation;
  const native = t3Platform();
  const catalog = appAtomRegistry.get(environmentCatalog.catalogValueAtom);
  if (!catalog.isReady || !native.androidDirectNotificationsEnabled()) return;

  const routes = await Effect.runPromise(
    Effect.gen(function* () {
      const store = yield* CredentialStore.ConnectionCredentialStore;
      return yield* Effect.forEach(catalog.entries.values(), (entry) =>
        Effect.gen(function* () {
          for (const profile of directNotificationProfiles(entry)) {
            const credential = Option.getOrNull(yield* store.get(profile.connectionId));
            const route = credential && directNotificationRoute(profile, credential);
            if (route) return route;
          }
          return null;
        }).pipe(Effect.orElseSucceed(() => null)),
      );
    }).pipe(provideAtomRuntime(appAtomRegistry, connectionAtomRuntime)),
  );
  if (request !== generation || currentAppState() !== "active") return;
  if (!native.androidDirectNotificationsEnabled()) return;
  const scheme = native.getAppBuild().bundleId.endsWith(".dev") ? "t3nitro-dev" : "t3nitro";
  native.updateAndroidDirectNotificationRoutes(JSON.stringify(routes.filter(Boolean)), scheme);
}

function scheduleUpdate() {
  if (currentAppState() !== "active") return;
  // Credentials are read from the secure connection store and passed only to the native service.
  void updateRoutes().catch(() => undefined);
}

export function installAndroidDirectNotifications() {
  if (Platform.OS !== "android") return () => {};
  const native = t3Platform();
  refreshSnapshot();
  native.setAndroidDirectNotificationListener(refreshSnapshot);
  const stopCatalog = appAtomRegistry.subscribe(
    environmentCatalog.catalogValueAtom,
    scheduleUpdate,
    { immediate: true },
  );
  const stopAppState = onAppStateChange((state) => {
    if (state !== "active") return;
    refreshSnapshot();
    scheduleUpdate();
  });
  return () => {
    generation += 1;
    stopCatalog();
    stopAppState();
    native.setAndroidDirectNotificationListener(undefined);
  };
}

export async function setAndroidDirectNotificationPreference(enabled: boolean) {
  const native = t3Platform();
  if (enabled && (await native.requestNotificationPermission()) !== "granted") return false;
  native.setAndroidDirectNotificationsEnabled(enabled);
  refreshSnapshot();
  scheduleUpdate();
  return true;
}

export function setAndroidDirectSubagentPreference(enabled: boolean) {
  t3Platform().setAndroidDirectSubagentAlertsEnabled(enabled);
  refreshSnapshot();
}
