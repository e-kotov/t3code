import type { ClientSettings } from "@t3tools/contracts/settings";
import { expect, it, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";

import "~/index.css";
import { render, stubGlobal } from "../../../test/render";

vi.mock(import("~/env"), async (original) => ({
  ...(await original()),
  isElectron: true,
}));
// The setting is device-local. Keep the unrelated server lock/clear hooks inert, while
// using the real client-settings snapshot, hydration, persistence and SettingsRow/Switch.
vi.mock(import("~/hooks/useSettings"), async (original) => ({
  ...(await original()),
  usePrimarySettingsAvailable: () => false,
}));
vi.mock(import("~/state/environments"), async (original) => ({
  ...(await original()),
  usePrimaryEnvironmentId: () => null,
  usePrimaryEnvironment: () => null,
}));
vi.mock(import("~/state/session"), async (original) => ({
  ...(await original()),
  useEnvironmentScope: () => false,
  useEnvironmentsWithScope: () => new Set(),
}));
vi.mock(import("~/state/entities"), async (original) => ({
  ...(await original()),
  useServerConfigs: () => new Map(),
}));
vi.mock(import("./useScopedSettings"), async (original) => ({
  ...(await original()),
  useClearScopedSettings: () => () => undefined,
  useClearProjectOverrides: () => () => undefined,
}));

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
  __resetClientSettingsPersistenceForTests();
  using _settings = {
    [Symbol.dispose]: () => __resetClientSettingsPersistenceForTests(),
  };
  await ensureClientSettingsHydrated();

  await using screen = await render(<ForkRemoteThreadLiveUpdatesRow />);
  const toggle = screen.getByRole("switch", { name: "Live updates from remote threads" });
  await expect.element(toggle).not.toBeChecked();
  await expect.element(screen.getByText(/Uses more network data and memory/)).toBeVisible();
  expect(persistence.writes).toEqual([]);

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
  await using reloaded = await render(<ForkRemoteThreadLiveUpdatesRow />);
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
});
