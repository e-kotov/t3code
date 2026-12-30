import { RegistryContext } from "@effect/atom-react";
import type { ClientSettings } from "@t3tools/contracts/settings";
import * as AtomRegistry from "effect/reactivity/AtomRegistry";
import { expect, it, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";

import "~/index.css";
import { render, stubGlobal } from "../../../test/render";

import { environmentCatalog } from "~/connection/catalog";
import {
  __resetClientSettingsPersistenceForTests,
  ensureClientSettingsHydrated,
} from "~/hooks/useSettings";
import { ForkRemoteThreadLiveUpdatesRow } from "./ForkRemoteThreadLiveUpdatesRow";

it("defaults off, saves and reloads the device's opt-in, then saves off again", async () => {
  const persistence = {
    saved: null as ClientSettings | null,
    writes: [] as ClientSettings[],
  };
  using _bridge = stubGlobal("desktopBridge", {
    getClientSettings: async () => persistence.saved,
    setClientSettings: async (settings: ClientSettings) => {
      persistence.saved = { ...settings };
      persistence.writes.push(persistence.saved);
    },
  });
  const registry = AtomRegistry.make({
    initialValues: [
      [
        environmentCatalog.catalogValueAtom,
        { isReady: true, entries: new Map() },
        { skipInitialRun: true },
      ],
    ],
  });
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
  expect(registry.getNodes().has(environmentCatalog.catalogAtom)).toBe(false);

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
  expect(registry.getNodes().has(environmentCatalog.catalogAtom)).toBe(false);
});
