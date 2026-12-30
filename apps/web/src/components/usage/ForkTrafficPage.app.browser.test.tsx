import { createMemoryHistory } from "@tanstack/react-router";
import { WS_METHODS } from "@t3tools/contracts/rpc";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import { USAGE_CONTRACT_VERSION, type UsageSummaryInput } from "@t3tools/contracts/usage";
import type * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import { expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { AppRoot } from "~/AppRoot";
import "~/components/ChatView";
import "~/index.css";
import { __setClientSettingsForTests } from "~/hooks/useSettings";
import { getRouter } from "~/router";
import {
  CODEX_PROVIDER,
  ENVIRONMENT_ID,
  answerRpc,
  installFakeEnvironment,
  threadWithHistory,
  type FakeDriver,
} from "../../../test/fakeEnvironment";
import { act, render } from "../../../test/render";
import { forkTrafficCounter } from "../../connection/forkTraffic";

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

// Emulate just the desktop Traffic capability, not Electron IPC or any real machine.
vi.mock(import("../../connection/forkTraffic"), async (original) => ({
  ...(await original()),
  forkDesktopTrafficAvailable: true,
}));

it("opens Traffic from the Usage route without starting usage or limits reads in that pane", async () => {
  const thread = threadWithHistory("traffic-route", 1);
  using _environment = installFakeEnvironment([thread], { providers: [CODEX_PROVIDER] });
  const readUsage = vi.fn((input: UsageSummaryInput) =>
    Effect.succeed({
      contractVersion: USAGE_CONTRACT_VERSION,
      readAt: "2026-11-13T16:00:00Z",
      timeZone: input.timeZone,
      sinceDay: input.sinceDay,
      untilDay: input.untilDay,
      buckets: [],
      sources: [],
      pricing: {
        status: "unavailable" as const,
        source: "fixture",
        fetchedAt: null,
        knownModels: 0,
      },
      scanDurationMs: 0,
    }),
  );
  const readLimits = vi.fn();
  const readRates = vi.fn(() =>
    Effect.succeed({
      status: "unavailable" as const,
      source: "fixture",
      fetchedAt: null,
      knownModels: 0,
    }),
  );
  using _rates = answerRpc(WS_METHODS.serverRefreshUsageRates, readRates);
  using _usage = answerRpc(WS_METHODS.serverGetUsageSummary, readUsage);
  using _limits = answerRpc(
    WS_METHODS.serverRefreshProviders,
    (input: { readonly limitsOnly?: boolean }) => {
      if (input.limitsOnly) readLimits();
      return Effect.succeed({ providers: [CODEX_PROVIDER] });
    },
  );
  __setClientSettingsForTests({
    ...DEFAULT_CLIENT_SETTINGS,
    onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
  });
  await page.viewport(1440, 1000);
  const router = getRouter(
    createMemoryHistory({ initialEntries: [`/${ENVIRONMENT_ID}/${thread.id}`] }),
  );
  await router.load();
  await using app = await render(<AppRoot router={router} />, { router: false });
  await expect.element(page.getByTestId("composer-editor")).toBeVisible();

  await act(() => router.navigate({ to: "/usage" }));
  await expect.element(page.getByRole("button", { name: "Traffic", exact: true })).toBeVisible();
  await vi.waitFor(() => {
    expect(readUsage).toHaveBeenCalled();
    expect(readLimits).toHaveBeenCalled();
  });
  await expect
    .element(page.getByRole("button", { name: "Refresh limits" }))
    .not.toHaveAttribute("aria-busy", "true");
  const usageBefore = readUsage.mock.calls.length;
  const limitsBefore = readLimits.mock.calls.length;
  const ratesBefore = readRates.mock.calls.length;

  await page.getByRole("button", { name: "Traffic", exact: true }).click();
  await expect.element(page.getByRole("heading", { name: "Traffic", exact: true })).toBeVisible();
  await expect
    .element(page.getByRole("button", { name: "Refresh limits" }))
    .not.toBeInTheDocument();
  expect(router.state.location.pathname).toBe("/usage");
  forkTrafficCounter.record("traffic-remote-fixture", "received", 2048);
  await expect
    .element(page.getByRole("rowheader", { name: "traffic-remote-fixture" }))
    .toBeVisible();
  expect(readUsage.mock.calls.length).toBe(usageBefore);
  expect(readLimits.mock.calls.length).toBe(limitsBefore);
  expect(readRates.mock.calls.length).toBe(ratesBefore);

  await page.getByRole("button", { name: "Tokens", exact: true }).click();
  await expect
    .element(page.getByRole("heading", { name: "Traffic", exact: true }))
    .not.toBeInTheDocument();
  await expect.element(page.getByRole("button", { name: "Refresh usage" })).toBeEnabled();
  await page.getByRole("button", { name: "Refresh usage" }).click();
  await vi.waitFor(() => {
    expect(readRates.mock.calls.length).toBeGreaterThan(ratesBefore);
    expect(readUsage.mock.calls.length).toBeGreaterThan(usageBefore);
  });
  expect(router.state.location.pathname).toBe("/usage");
});
