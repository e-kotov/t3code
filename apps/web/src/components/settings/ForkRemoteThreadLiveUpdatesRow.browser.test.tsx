import { RegistryContext } from "@effect/atom-react";
import type { ClientSettings } from "@t3tools/contracts/settings";
import * as AtomRegistry from "effect/reactivity/AtomRegistry";
import { expect, it, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";

import "~/index.css";
import { render, stubGlobal } from "../../../test/render";

it("defaults off, saves and reloads the device's opt-in, then saves off again", async () => {
  const persistence = {
    saved: null as ClientSettings | null,
    writes: [] as ClientSettings[],
  };
  let catalogReads = 0;
  let catalogWrites = 0;
  const networkAttempts: string[] = [];
  const originalFetch = globalThis.fetch;
  using _fetch = stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input), window.location.href);
    if (
      url.origin !== window.location.origin ||
      /^\/(api|oauth|\.well-known|ws)(\/|$)/.test(url.pathname)
    ) {
      networkAttempts.push(url.pathname);
      return Promise.reject(new TypeError("Unexpected network request in device settings fixture"));
    }
    return originalFetch(input, init);
  });
  using _webSocket = stubGlobal(
    "WebSocket",
    Object.assign(
      function () {
        networkAttempts.push("WebSocket");
        throw new TypeError("Unexpected socket in device settings fixture");
      },
      { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 },
    ),
  );
  using _bridge = stubGlobal("desktopBridge", {
    getAppBranding: () => null,
    getClientPlatform: () => "linux",
    getRelayTelemetryEnabled: () => false,
    getConnectionCatalog: async () => {
      catalogReads++;
      return null;
    },
    setConnectionCatalog: async () => {
      catalogWrites++;
      throw new Error("Unexpected connection catalog write in device settings fixture");
    },
    getLocalEnvironmentEnabled: () => false,
    getLocalEnvironmentBootstraps: () => [],
    getLocalEnvironmentBearerToken: async () => null,
    getClientSettings: async () => persistence.saved,
    setClientSettings: async (settings: ClientSettings) => {
      persistence.saved = { ...settings };
      persistence.writes.push(persistence.saved);
    },
  });
  // A desktop with its local backend disabled has no primary discovery stream.
  const { environmentCatalog } = await import("~/connection/catalog");
  const { __resetClientSettingsPersistenceForTests, ensureClientSettingsHydrated } =
    await import("~/hooks/useSettings");
  const { ForkRemoteThreadLiveUpdatesRow } = await import("./ForkRemoteThreadLiveUpdatesRow");
  const registry = AtomRegistry.make();
  using _registry = { [Symbol.dispose]: () => registry.dispose() };
  using _catalog = { [Symbol.dispose]: registry.mount(environmentCatalog.catalogValueAtom) };
  __resetClientSettingsPersistenceForTests();
  using _settings = {
    [Symbol.dispose]: () => __resetClientSettingsPersistenceForTests(),
  };
  await ensureClientSettingsHydrated();

  await using screen = await render(
    <RegistryContext.Provider value={registry}>
      <ForkRemoteThreadLiveUpdatesRow />
    </RegistryContext.Provider>,
  );
  const toggle = screen.getByRole("switch", { name: "Live updates from remote threads" });
  await expect.element(toggle).not.toBeChecked();
  await expect.element(screen.getByText(/Uses more network data and memory/)).toBeVisible();
  expect(persistence.writes).toEqual([]);
  await vi.waitFor(() => {
    const catalog = registry.get(environmentCatalog.catalogValueAtom);
    expect(catalog.isReady).toBe(true);
    expect(catalog.entries.size).toBe(0);
  });
  expect(catalogReads).toBeGreaterThan(0);
  expect(catalogWrites).toBe(0);
  expect(networkAttempts).toEqual([]);

  await userEvent.click(toggle);
  await expect.element(toggle).toBeChecked();
  await vi.waitFor(() =>
    expect(persistence.writes.map((settings) => settings.remoteThreadLiveUpdatesEnabled)).toEqual([
      true,
    ]),
  );

  await screen.unmount();
  __resetClientSettingsPersistenceForTests();
  await ensureClientSettingsHydrated();
  await using reloaded = await render(
    <RegistryContext.Provider value={registry}>
      <ForkRemoteThreadLiveUpdatesRow />
    </RegistryContext.Provider>,
  );
  const restored = reloaded.getByRole("switch", { name: "Live updates from remote threads" });
  await expect.element(restored).toBeChecked();
  expect(persistence.writes).toHaveLength(1);

  await userEvent.click(restored);
  await expect.element(restored).not.toBeChecked();
  await vi.waitFor(() =>
    expect(persistence.writes.map((settings) => settings.remoteThreadLiveUpdatesEnabled)).toEqual([
      true,
      false,
    ]),
  );
  expect(registry.get(environmentCatalog.catalogValueAtom).entries.size).toBe(0);
  expect(catalogReads).toBeGreaterThan(0);
  expect(catalogWrites).toBe(0);
  expect(networkAttempts).toEqual([]);
});
