import { RegistryContext } from "@effect/atom-react";
import type { ClientSettings } from "@t3tools/contracts/settings";
import * as AtomRegistry from "effect/reactivity/AtomRegistry";
import { expect, it, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";

import "~/index.css";
import { render, stubGlobal } from "../../../test/render";

it("keeps sidebar grouping, multiline rows and group tint independent device preferences", async () => {
  const persistence = { saved: null as ClientSettings | null, writes: [] as ClientSettings[] };
  const networkAttempts: string[] = [];
  const originalFetch = globalThis.fetch;
  using _fetch = stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input), window.location.href);
    if (
      url.origin !== window.location.origin ||
      /^\/(api|oauth|\.well-known|ws)(\/|$)/.test(url.pathname)
    ) {
      networkAttempts.push(url.pathname);
      return Promise.reject(
        new TypeError("Unexpected network request in sidebar settings fixture"),
      );
    }
    return originalFetch(input, init);
  });
  using _webSocket = stubGlobal(
    "WebSocket",
    Object.assign(
      function () {
        networkAttempts.push("WebSocket");
        throw new TypeError("Unexpected socket in sidebar settings fixture");
      },
      { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 },
    ),
  );
  using _bridge = stubGlobal("desktopBridge", {
    getAppBranding: () => null,
    getClientPlatform: () => "linux",
    getRelayTelemetryEnabled: () => false,
    getConnectionCatalog: async () => null,
    setConnectionCatalog: async () => {
      throw new Error("Unexpected connection catalog write in sidebar settings fixture");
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
  const { environmentCatalog } = await import("~/connection/catalog");
  const { __resetClientSettingsPersistenceForTests, ensureClientSettingsHydrated } =
    await import("~/hooks/useSettings");
  const { SettingsScopeProvider } = await import("./SettingsScopeContext");
  const { BoringSidebarRow, ThreadGroupTintRow } = await import("./ForkSidebarLabsRows");
  const registry = AtomRegistry.make();
  using _registry = { [Symbol.dispose]: () => registry.dispose() };
  using _catalog = { [Symbol.dispose]: registry.mount(environmentCatalog.catalogValueAtom) };
  __resetClientSettingsPersistenceForTests();
  using _settings = { [Symbol.dispose]: () => __resetClientSettingsPersistenceForTests() };
  await ensureClientSettingsHydrated();
  const panel = () => (
    <RegistryContext.Provider value={registry}>
      <SettingsScopeProvider search={{}} onChange={() => {}}>
        <BoringSidebarRow />
        <ThreadGroupTintRow />
      </SettingsScopeProvider>
    </RegistryContext.Provider>
  );
  {
    await using screen = await render(panel());
    const grouping = screen.getByRole("switch", { name: "Boring sidebar (group by project)" });
    const multiline = screen.getByRole("switch", { name: "Two-line folder rows" });
    const tint = screen.getByRole("switch", { name: "Group color background" });
    await expect.element(grouping).not.toBeChecked();
    await expect.element(multiline).not.toBeInTheDocument();
    await expect.element(tint).not.toBeChecked();
    expect(persistence.writes).toEqual([]);
    await userEvent.click(grouping);
    await expect.element(multiline).toBeVisible();
    await expect.element(multiline).not.toBeChecked();
    await vi.waitFor(() => expect(persistence.saved?.boringSidebarEnabled).toBe(true));
    await userEvent.click(multiline);
    await expect.element(multiline).toBeChecked();
    await vi.waitFor(() => expect(persistence.saved?.boringSidebarMultilineRows).toBe(true));
    await userEvent.click(tint);
    await expect.element(tint).toBeChecked();
    await vi.waitFor(() => expect(persistence.saved?.sidebarThreadGroupTint).toBe(true));
    await userEvent.click(grouping);
    await expect.element(multiline).not.toBeInTheDocument();
    await vi.waitFor(() => expect(persistence.saved?.boringSidebarEnabled).toBe(false));
    expect(persistence.saved?.boringSidebarMultilineRows).toBe(true);
    expect(persistence.saved?.sidebarThreadGroupTint).toBe(true);
  }
  __resetClientSettingsPersistenceForTests();
  await ensureClientSettingsHydrated();
  await using screen = await render(panel());
  await expect
    .element(screen.getByRole("switch", { name: "Boring sidebar (group by project)" }))
    .not.toBeChecked();
  await expect
    .element(screen.getByRole("switch", { name: "Group color background" }))
    .toBeChecked();
  await userEvent.click(screen.getByRole("switch", { name: "Boring sidebar (group by project)" }));
  await expect.element(screen.getByRole("switch", { name: "Two-line folder rows" })).toBeChecked();
  await vi.waitFor(() => expect(persistence.saved?.boringSidebarEnabled).toBe(true));
  expect(networkAttempts).toEqual([]);
});
