import { createMemoryHistory } from "@tanstack/react-router";
import {
  DEFAULT_SERVER_SETTINGS,
  type ServerSettingsPatch,
  ThreadId,
  WS_METHODS,
} from "@t3tools/contracts";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import { applyServerSettingsPatch } from "@t3tools/shared/serverSettings";
import type * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import { expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { AppRoot } from "~/AppRoot";
import "~/components/ChatView";
import { __setClientSettingsForTests } from "~/hooks/useSettings";
import { getRouter } from "~/router";
import {
  answerRpc,
  installFakeEnvironment,
  threadWithHistory,
  type FakeDriver,
} from "../../../test/fakeEnvironment";
import { render } from "../../../test/render";
import "../../index.css";

// The socket is the only fake layer.
vi.mock(
  "../../../../../packages/client-runtime/src/connection/driver.ts",
  async (importOriginal) => {
    const [actual, { fakeDriver }, Layer] = await Promise.all([
      importOriginal<{ readonly ConnectionDriver: Context.Key<unknown, FakeDriver> }>(),
      import("../../../test/fakeEnvironment"),
      import("effect/Layer"),
    ]);
    return { ...actual, layer: Layer.succeed(actual.ConnectionDriver, fakeDriver) };
  },
);

// The fake server has no machine policy, like a fork server from before them.
it("shows and clears a warming thread that an older server's global Never hides", async () => {
  const warmed = ThreadId.make("warmed");
  const older = { idleCompaction: "off", cacheWarmingSessions: { [warmed]: true } } as const;
  const patches: ServerSettingsPatch[] = [];
  using _environment = installFakeEnvironment([threadWithHistory("idle-settings", 1)], {
    settings: older,
  });
  using _save = answerRpc(
    WS_METHODS.serverUpdateSettings,
    ({ patch }: { readonly patch: ServerSettingsPatch }) => {
      patches.push(patch);
      const settings = applyServerSettingsPatch(DEFAULT_SERVER_SETTINGS, older);
      return Effect.succeed(applyServerSettingsPatch(settings, patch));
    },
  );
  __setClientSettingsForTests({
    ...DEFAULT_CLIENT_SETTINGS,
    onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
  });
  const router = getRouter(createMemoryHistory({ initialEntries: ["/settings/providers"] }));
  await router.load();
  await using _app = await render(<AppRoot router={router} />, {
    // AppRoot brings its own router.
    router: false,
  });
  const mode = page.getByRole("combobox", { name: "Compact idle threads" });
  await expect.element(mode).toHaveTextContent("Older settings");
  await mode.click();
  await page.getByRole("option", { name: "When you return" }).click();
  await vi.waitFor(() =>
    expect(patches).toEqual([
      { idleCompaction: "onReturn", cacheWarmingSessions: { [warmed]: false } },
    ]),
  );
});
