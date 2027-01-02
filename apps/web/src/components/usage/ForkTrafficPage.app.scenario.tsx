import { createMemoryHistory } from "@tanstack/react-router";
import { AuthStandardClientScopes } from "@t3tools/contracts/auth";
import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { ORCHESTRATION_V2_WS_METHODS } from "@t3tools/contracts/orchestrationV2";
import { WS_METHODS } from "@t3tools/contracts/rpc";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import { DEFAULT_RESOLVED_KEYBINDINGS } from "@t3tools/shared/keybindings";
import { USAGE_CONTRACT_VERSION, UsageSummaryInput } from "@t3tools/contracts/usage";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as SecureRandom from "effect/crypto/SecureRandom";
import { expect, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { makeFakeHost } from "../../../../../packages/client-runtime/testkit/FakeHost";
import "~/index.css";
import { render, stubGlobal } from "../../../test/render";

const decodeUsageSummaryInput = Schema.decodeUnknownEffect(UsageSummaryInput);

export const runForkTrafficRouteScenario = Effect.fn("runForkTrafficRouteScenario")(function* (
  scenario: "traffic" | "preferences" | "grouping",
) {
  const host = yield* makeFakeHost({
    environmentId: EnvironmentId.make("traffic-fixture"),
    httpBaseUrl: window.location.origin,
    serverConfig: {
      keybindings: DEFAULT_RESOLVED_KEYBINDINGS.filter(
        (binding) => binding.command === "usage.tokens",
      ),
    },
  });
  host.setSessionOverride({
    authenticated: true,
    scopes: AuthStandardClientScopes,
    sessionMethod: "browser-session-cookie",
  });
  const shell = {
    schemaVersion: 1,
    snapshotSequence: 0,
    threads: [],
    archivedThreads: [],
    projects: [],
  };
  host.setHttpHandler("/api/orchestration/shell", () => Effect.succeed(Response.json(shell)));
  host.setHttpHandler("/api/observability/v1/traces", () => Effect.succeed(Response.json({})));
  host.setRpcHandler(
    ORCHESTRATION_V2_WS_METHODS.subscribeShell,
    ({ socket, request, interrupted }) =>
      Effect.sync(() =>
        socket.sendChunk(request.id, [
          { kind: "snapshot", snapshot: shell },
          { kind: "synchronized" },
        ]),
      ).pipe(Effect.andThen(Deferred.await(interrupted))),
  );
  const pricing = {
    status: "unavailable",
    source: "fixture",
    fetchedAt: null,
    knownModels: 0,
  };
  let usageReads = 0;
  let limitsReads = 0;
  let ratesReads = 0;
  host.setRpcHandler(WS_METHODS.serverGetUsageSummary, ({ socket, request }) =>
    Effect.gen(function* () {
      const input = yield* decodeUsageSummaryInput(request.payload).pipe(Effect.orDie);
      usageReads++;
      socket.sendExitSuccess(request.id, {
        contractVersion: USAGE_CONTRACT_VERSION,
        readAt: "2026-11-13T16:00:00Z",
        timeZone: input.timeZone,
        sinceDay: input.sinceDay,
        untilDay: input.untilDay,
        buckets: [],
        sources: [],
        pricing,
        scanDurationMs: 0,
      });
    }),
  );
  host.setRpcHandler(WS_METHODS.serverRefreshProviders, ({ socket, request }) =>
    Effect.sync(() => {
      const input = request.payload;
      if (
        typeof input === "object" &&
        input !== null &&
        "limitsOnly" in input &&
        input.limitsOnly === true
      ) {
        limitsReads++;
      }
      socket.sendExitSuccess(request.id, { providers: [] });
    }),
  );
  host.setRpcHandler(WS_METHODS.serverRefreshUsageRates, ({ socket, request }) =>
    Effect.sync(() => {
      ratesReads++;
      socket.sendExitSuccess(request.id, pricing);
    }),
  );

  yield* Effect.promise(async () => {
    // Only external network boundaries are replaced. Bootstrap, transport, RPC clients,
    // routing, and the mounted usage readers all use their real production implementation.
    const originalFetch = globalThis.fetch;
    using _fetch = stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(
        input instanceof Request ? input.url : String(input),
        window.location.href,
      );
      if (url.origin !== window.location.origin) {
        return Promise.reject(new TypeError("Unexpected external request in Traffic fixture"));
      }
      if (/^\/(api|oauth|\.well-known)\//.test(url.pathname)) {
        return host.handleFetch(url, init ?? {});
      }
      return originalFetch(input, init);
    });
    using _webSocket = stubGlobal(
      "WebSocket",
      Object.assign(
        function (url: string | URL) {
          const endpoint = new URL(String(url));
          if (endpoint.origin !== new URL(host.wsBaseUrl).origin) {
            throw new TypeError("Unexpected socket in Traffic fixture");
          }
          return host.openSocket(endpoint.toString());
        },
        { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 },
      ),
    );

    const { AppRoot } = await import("~/AppRoot");
    const { __setClientSettingsForTests } = await import("~/hooks/useSettings");
    const { getRouter } = await import("~/router");
    const { ForkTrafficCapability, ForkTrafficHistorySource } = await import("./ForkTrafficPage");
    const { createForkTrafficHistory } = await import("../../connection/forkTrafficHistory");
    const name = `traffic-route-${SecureRandom.uuidV4Unsafe()}`;
    const history = createForkTrafficHistory(() => indexedDB, Date.now, name);
    let historyUnavailable = false;
    const historySource = {
      read: (days: number) =>
        historyUnavailable
          ? Promise.reject(new Error("Fixture history unavailable"))
          : history.read(days),
    };
    await using _history = {
      [Symbol.asyncDispose]: async () => {
        await history.close();
        indexedDB.deleteDatabase(name);
      },
    };
    const { saveUsagePagePreferences } = await import("./usagePagePreferences");
    saveUsagePagePreferences({ metric: "limits", windowDays: 30 });
    __setClientSettingsForTests({
      ...DEFAULT_CLIENT_SETTINGS,
      onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
      timestampFormat: "24-hour",
    });
    await page.viewport(1440, 1000);
    const router = getRouter(createMemoryHistory({ initialEntries: ["/usage"] }));
    await router.load();
    await using _app = await render(
      <ForkTrafficCapability value={true}>
        <ForkTrafficHistorySource value={historySource}>
          <AppRoot router={router} />
        </ForkTrafficHistorySource>
      </ForkTrafficCapability>,
      { router: false },
    );
    await expect.element(page.getByRole("button", { name: "Traffic", exact: true })).toBeVisible();
    if (scenario === "grouping") {
      history.http("second-remote", 512, "onDemand", { harness: "codex", project: "p" });
      await page.getByRole("button", { name: "Traffic", exact: true }).click();
      await expect
        .element(page.getByRole("heading", { name: "Daily received traffic", exact: true }))
        .toBeVisible();
      const chartMachine = page
        .getByRole("group", { name: "Traffic chart grouping" })
        .getByRole("button", { name: "Machine", exact: true });
      const breakdown = page.getByRole("group", { name: "Traffic breakdown grouping" });
      const breakdownProject = breakdown.getByRole("button", { name: "Project", exact: true });
      const breakdownMachine = breakdown.getByRole("button", { name: "Machine", exact: true });
      const projectRow = page.getByRole("row", { name: /Unavailable project.*second-remote/ });
      await chartMachine.click();
      await breakdownProject.click();
      await expect.element(projectRow.getByText("512 B", { exact: true })).toBeVisible();
      await page.getByRole("button", { name: "Past 24h", exact: true }).click();
      await expect
        .element(page.getByRole("heading", { name: "Hourly received traffic" }))
        .toBeVisible();
      await expect.element(chartMachine).toHaveAttribute("aria-pressed", "true");
      await expect.element(breakdownProject).toHaveAttribute("aria-pressed", "true");
      await expect.element(projectRow.getByText("512 B", { exact: true })).toBeVisible();
      history.http("second-remote", 1024, "onDemand", { harness: "codex", project: "p" });
      await expect.element(page.getByRole("button", { name: "Refresh traffic" })).toBeEnabled();
      await page.getByRole("button", { name: "Refresh traffic" }).click();
      await expect.element(projectRow.getByText("1.5 KiB", { exact: true })).toBeVisible();
      await expect.element(chartMachine).toHaveAttribute("aria-pressed", "true");
      await expect.element(breakdownProject).toHaveAttribute("aria-pressed", "true");
      await breakdownMachine.click();
      await page.getByRole("button", { name: "30 days", exact: true }).click();
      await expect
        .element(page.getByRole("heading", { name: "Daily received traffic" }))
        .toBeVisible();
      await expect.element(chartMachine).toHaveAttribute("aria-pressed", "true");
      await expect.element(breakdownMachine).toHaveAttribute("aria-pressed", "true");
      await expect
        .element(
          page.getByRole("row", { name: /second-remote/ }).getByText("1.5 KiB", { exact: true }),
        )
        .toBeVisible();
      expect(router.state.location.pathname).toBe("/usage");
      return;
    }
    await vi.waitFor(() => {
      expect(usageReads).toBeGreaterThan(0);
      expect(limitsReads).toBeGreaterThan(0);
    });
    await expect
      .element(page.getByRole("button", { name: "Refresh limits" }))
      .not.toHaveAttribute("aria-busy", "true");
    const usageBefore = usageReads;
    const limitsBefore = limitsReads;
    const ratesBefore = ratesReads;

    if (scenario === "traffic") {
      await page.getByRole("button", { name: "Traffic", exact: true }).click();
      await expect
        .element(page.getByRole("heading", { name: "Daily received traffic", exact: true }))
        .toBeVisible();
      await expect
        .element(page.getByRole("button", { name: "Refresh limits" }))
        .not.toBeInTheDocument();
      expect(router.state.location.pathname).toBe("/usage");
      history.receive("traffic-remote-fixture", 2048);
      history.http("second-remote", 512, "onDemand", { harness: "codex", project: "p" });
      await expect.element(page.getByRole("button", { name: "Refresh traffic" })).toBeEnabled();
      await page.getByRole("button", { name: "Refresh traffic" }).click();
      await expect
        .element(page.getByRole("rowheader", { name: "traffic-remote-fixture" }))
        .toBeVisible();
      await page.getByRole("combobox", { name: "Traffic environment" }).click();
      await page.getByRole("option", { name: "second-remote" }).click();
      await expect
        .element(page.getByRole("rowheader", { name: "traffic-remote-fixture" }))
        .not.toBeInTheDocument();
      await expect
        .element(
          page.getByRole("row", { name: /second-remote/ }).getByText("512 B", { exact: true }),
        )
        .toBeVisible();
      await page.getByRole("combobox", { name: "Traffic harness" }).click();
      await page.getByRole("option", { name: "Codex", exact: true }).click();
      await expect.element(page.getByRole("rowheader", { name: "second-remote" })).toBeVisible();
      await page.getByRole("combobox", { name: "Traffic harness" }).click();
      await page.getByRole("option", { name: "All harnesses" }).click();
      historyUnavailable = true;
      await expect.element(page.getByRole("button", { name: "Refresh traffic" })).toBeEnabled();
      await page.getByRole("button", { name: "Refresh traffic" }).click();
      await expect
        .element(page.getByText(/historical periods and filters do not apply/))
        .toBeVisible();
      await expect
        .element(page.getByRole("combobox", { name: "Traffic environment" }))
        .toBeDisabled();
      historyUnavailable = false;
      await expect.element(page.getByRole("button", { name: "Refresh traffic" })).toBeEnabled();
      await page.getByRole("button", { name: "Refresh traffic" }).click();
      await expect
        .element(page.getByRole("heading", { name: "Daily received traffic" }))
        .toBeVisible();
      await page.getByRole("combobox", { name: "Traffic environment" }).click();
      await page.getByRole("option", { name: "All environments" }).click();
      await page.getByRole("button", { name: "Past 24h", exact: true }).click();
      await expect
        .element(page.getByRole("heading", { name: "Hourly received traffic" }))
        .toBeVisible();
      await page.getByRole("button", { name: "30 days", exact: true }).click();
      await expect
        .element(page.getByRole("heading", { name: "Daily received traffic" }))
        .toBeVisible();
      await page.viewport(600, 800);
      await expect.element(page.getByRole("combobox", { name: "Usage period" })).toBeVisible();
      await expect.element(page.getByRole("combobox", { name: "Usage metric" })).toBeVisible();
      await page.viewport(1440, 1000);
      expect(usageReads).toBe(usageBefore);
      expect(limitsReads).toBe(limitsBefore);
      expect(ratesReads).toBe(ratesBefore);

      await page.getByRole("button", { name: "Tokens", exact: true }).click();
      await expect
        .element(page.getByRole("heading", { name: "Daily received traffic", exact: true }))
        .not.toBeInTheDocument();
      await expect.element(page.getByRole("button", { name: "Refresh usage" })).toBeEnabled();
      await page.getByRole("button", { name: "Refresh usage" }).click();
      await vi.waitFor(() => {
        expect(ratesReads).toBeGreaterThan(ratesBefore);
        expect(usageReads).toBeGreaterThan(usageBefore);
      });
      expect(router.state.location.pathname).toBe("/usage");

      return;
    }
    await page.getByRole("button", { name: "Tokens", exact: true }).click();
    await expect.element(page.getByRole("button", { name: "Refresh usage" })).toBeVisible();

    // A failed preference write must not undo in-memory choices on a pane switch.
    const storageKey = "t3code:usage-page-preferences:v1";
    const stored = window.localStorage.getItem(storageKey);
    const originalSetItem = Storage.prototype.setItem;
    let rejectedWrites = 0;
    using _reject = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
      this: Storage,
      key,
      value,
    ) {
      if (key === storageKey) {
        rejectedWrites++;
        throw new DOMException("Fixture refuses preference writes", "QuotaExceededError");
      }
      originalSetItem.call(this, key, value);
    });
    await page.getByRole("button", { name: "Cost", exact: true }).click();
    await page.getByRole("button", { name: "7 days", exact: true }).click();
    const costButton = page.getByRole("button", { name: "Cost", exact: true }).element();
    await page.getByRole("button", { name: "All providers", exact: true }).click();
    const codexMenuItem = page.getByRole("menuitemcheckbox", { name: "Codex", exact: true });
    await expect.element(codexMenuItem).toBeVisible();
    // The trigger click can return before the portalled menu opens and becomes interactive.
    await vi.waitFor(() => {
      const menu = codexMenuItem.element().closest('[data-slot="menu-popup"][data-open]');
      expect(menu).not.toBeNull();
      expect(menu?.closest("[inert], [data-base-ui-inert]")).toBeNull();
    });
    // A nested menu may be open while focus temporarily lands outside the menu.
    expect(
      document.body.dispatchEvent(
        new KeyboardEvent("keydown", { key: "t", bubbles: true, cancelable: true }),
      ),
    ).toBe(true);
    expect(costButton.getAttribute("aria-pressed")).toBe("true");
    await codexMenuItem.click();
    await userEvent.keyboard("{Escape}");
    await expect
      .element(page.getByRole("menuitemcheckbox", { name: "Codex" }))
      .not.toBeInTheDocument();
    await vi.waitFor(() =>
      expect(
        document.querySelector('[data-slot="menu-popup"]:is([data-open],[data-ending-style])'),
      ).toBeNull(),
    );
    expect(
      document.body.dispatchEvent(
        new KeyboardEvent("keydown", { key: "t", bubbles: true, cancelable: true }),
      ),
    ).toBe(false);
    await expect
      .element(page.getByRole("button", { name: "Tokens", exact: true }))
      .toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Cost", exact: true }).click();
    await expect
      .element(page.getByRole("button", { name: "7 days", exact: true }))
      .toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Traffic", exact: true }).click();
    await expect
      .element(page.getByRole("heading", { name: "Daily received traffic", exact: true }))
      .toBeVisible();
    for (let index = 0; index < 32; index++) {
      history.receive(`scroll-fixture-${index}`, 1);
    }
    await expect
      .element(page.getByRole("rowheader", { name: "scroll-fixture-31" }))
      .toBeInTheDocument();
    const table = page
      .getByRole("rowheader", { name: "scroll-fixture-31" })
      .element()
      .closest("table")!;
    const viewport = table.closest<HTMLElement>('[data-slot="scroll-area-viewport"]')!;
    expect(viewport.scrollHeight).toBeGreaterThan(viewport.clientHeight);
    viewport.scrollTop = viewport.scrollHeight;
    expect(viewport.scrollTop).toBeGreaterThan(0);

    await page.getByRole("button", { name: "Limits", exact: true }).click();
    await expect.element(page.getByRole("button", { name: "Refresh limits" })).toBeVisible();
    await expect
      .element(page.getByRole("button", { name: "Limits", exact: true }))
      .toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Cost", exact: true }).click();
    await expect
      .element(page.getByRole("button", { name: "7 days", exact: true }))
      .toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: /^\d+ providers$/ }).click();
    await expect
      .element(page.getByRole("menuitemcheckbox", { name: "Codex", exact: true }))
      .toHaveAttribute("aria-checked", "false");
    await userEvent.keyboard("{Escape}");
    expect(rejectedWrites).toBeGreaterThanOrEqual(4);
    expect(window.localStorage.getItem(storageKey)).toBe(stored);
  });
});
