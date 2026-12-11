import { CredentialStore } from "@t3tools/client-runtime/connection";
import { provideAtomRuntime } from "@t3tools/client-runtime/state/runtime";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { Atom } from "effect/reactivity";
import { Platform } from "nitro-ui-core";
import { useSyncExternalStore } from "react";

import { connectionAtomRuntime } from "../../connection/runtime.ts";
import { currentAppState, onAppStateChange } from "../../platform/deviceSignals.ts";
import { t3Platform } from "../../platform/native.ts";
import { environmentCatalog } from "../../state/environments.ts";
import { appAtomRegistry } from "../../state/registry.ts";
import { environmentSession } from "../../state/server.ts";
import {
  directNotificationProfiles,
  directNotificationRoute,
  preparedDirectNotificationRoute,
} from "./directNotificationRoutes.ts";

const listeners = new Set<() => void>();
let snapshot = { enabled: false, subagentAlerts: false, status: "" };
let generation = 0;

const routeInputs = Atom.make((get) => {
  const catalog = get(environmentCatalog.catalogValueAtom);
  if (!catalog.isReady) return null;
  return Array.from(catalog.entries.values(), (entry) => ({
    entry,
    prepared: Option.getOrNull(
      get(environmentSession.preparedConnectionValueAtom(entry.target.environmentId)),
    ),
  }));
});

type DirectRoute = NonNullable<ReturnType<typeof preparedDirectNotificationRoute>>;
const lastPreparedRoutes = new Map<string, { connectionId: string; route: DirectRoute }>();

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
  const inputs = appAtomRegistry.get(routeInputs);
  if (inputs === null || !native.androidDirectNotificationsEnabled()) return;

  const active = new Set(
    inputs
      .filter(({ entry }) => entry.enabled)
      .map(({ entry }) => String(entry.target.environmentId)),
  );
  for (const id of lastPreparedRoutes.keys()) {
    if (!active.has(id)) lastPreparedRoutes.delete(id);
  }

  const routes = await Effect.runPromise(
    Effect.gen(function* () {
      const store = yield* CredentialStore.ConnectionCredentialStore;
      return yield* Effect.forEach(inputs, ({ entry, prepared }) =>
        Effect.gen(function* () {
          if (!entry.enabled || entry.unsupportedReason) return null;
          const id = entry.target.environmentId;
          if (prepared !== null) {
            const route = preparedDirectNotificationRoute(prepared);
            if (route === null) lastPreparedRoutes.delete(id);
            else lastPreparedRoutes.set(id, { connectionId: prepared.target.connectionId, route });
            return route;
          }
          const profiles = directNotificationProfiles(entry);
          const last = lastPreparedRoutes.get(id);
          if (
            last !== undefined &&
            profiles.some(({ connectionId }) => connectionId === last.connectionId)
          ) {
            return last.route;
          }
          lastPreparedRoutes.delete(id);
          for (const profile of profiles) {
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
  const stopCatalog = appAtomRegistry.subscribe(routeInputs, scheduleUpdate, { immediate: true });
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
  if (!enabled) lastPreparedRoutes.clear();
  refreshSnapshot();
  scheduleUpdate();
  return true;
}

export function setAndroidDirectSubagentPreference(enabled: boolean) {
  t3Platform().setAndroidDirectSubagentAlertsEnabled(enabled);
  refreshSnapshot();
}
