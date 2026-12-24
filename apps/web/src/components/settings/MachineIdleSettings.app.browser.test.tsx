import { createMemoryHistory } from "@tanstack/react-router";
import { ThreadId } from "@t3tools/contracts/baseSchemas";
import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { WS_METHODS } from "@t3tools/contracts/rpc";
import {
  DEFAULT_SERVER_SETTINGS,
  type ServerSettingsPatch,
  DEFAULT_CLIENT_SETTINGS,
} from "@t3tools/contracts/settings";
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

/** The Providers page, connected to a server from before machine policies. */
async function openProviders(older: ServerSettingsPatch) {
  const patches: ServerSettingsPatch[] = [];
  const stack = new AsyncDisposableStack();
  stack.use(
    installFakeEnvironment([threadWithHistory("idle-settings", 1)], { settings: { ...older } }),
  );
  stack.use(
    answerRpc(
      WS_METHODS.serverUpdateSettings,
      ({ patch }: { readonly patch: ServerSettingsPatch }) => {
        patches.push(patch);
        const settings = applyServerSettingsPatch(DEFAULT_SERVER_SETTINGS, older);
        return Effect.succeed(applyServerSettingsPatch(settings, patch));
      },
    ),
  );
  __setClientSettingsForTests({
    ...DEFAULT_CLIENT_SETTINGS,
    onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
  });
  const router = getRouter(createMemoryHistory({ initialEntries: ["/settings/providers"] }));
  await router.load();
  // AppRoot brings its own router.
  stack.use(await render(<AppRoot router={router} />, { router: false }));
  return {
    patches,
    mode: page.getByRole("combobox", { name: "Compact idle threads" }),
    [Symbol.asyncDispose]: () => stack.disposeAsync(),
  };
}

it("shows and clears a warming thread that an older server's global Never hides", async () => {
  const warmed = ThreadId.make("warmed");
  await using providers = await openProviders({
    idleCompaction: "off",
    cacheWarmingSessions: { [warmed]: true },
  });
  await expect.element(providers.mode).toHaveTextContent("Older settings");
  await providers.mode.click();
  await page.getByRole("option", { name: "When you return" }).click();
  await vi.waitFor(() =>
    expect(providers.patches).toEqual([
      { idleCompaction: "onReturn", cacheWarmingSessions: { [warmed]: false } },
    ]),
  );
});

it.each([
  ["off", "Older settings"],
  ["onReturn", "When you return"],
] as const)(
  "does not offer Never under an older server's global %s while a Claude account ignores it",
  async (idleCompaction, shown) => {
    await using providers = await openProviders({
      idleCompaction,
      providerInstances: {
        [ProviderInstanceId.make("claudeAgent")]: {
          driver: ProviderDriverKind.make("claudeAgent"),
          config: { idleCompaction: "beforeCacheExpires" },
        },
      },
    });
    await expect.element(providers.mode).toHaveTextContent(shown);
    await providers.mode.click();
    await expect
      .element(page.getByRole("option", { name: "Never" }))
      .toHaveAttribute("data-disabled");
  },
);
