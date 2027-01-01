import { RegistryContext } from "@effect/atom-react";
import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import type { ServerProvider } from "@t3tools/contracts/server";
import { expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import "~/index.css";
import { render } from "../../../test/render";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { __setClientSettingsForTests, getClientSettings } from "../../hooks/useSettings";
import { UsageLimitsPooled } from "./UsageLimitsPooled";

const now = Date.parse("2026-01-01T00:00:00.000Z");

function claude(instanceId: string, usedPercent: number, resetsAt: string): ServerProvider {
  return {
    instanceId: ProviderInstanceId.make(instanceId),
    driver: ProviderDriverKind.make("claudeAgent"),
    displayName: "Claude",
    enabled: true,
    installed: true,
    version: null,
    status: "ready",
    auth: { status: "authenticated", email: `${instanceId}@example.com` },
    checkedAt: "2026-01-01T00:00:00.000Z",
    models: [],
    slashCommands: [],
    skills: [],
    usageLimits: {
      checkedAt: "2026-01-01T00:00:00.000Z",
      windows: [
        {
          id: "seven_day",
          kind: "weekly",
          label: "Weekly",
          usedPercent,
          resetsAt,
          windowDurationMins: 7 * 24 * 60,
        },
      ],
    },
  };
}

function antigravity(name: string, weeklyUsed: number, expired = false): ServerProvider {
  const base = claude(name, 0, "2026-01-03T00:00:00Z");
  return {
    ...base,
    driver: ProviderDriverKind.make("antigravity"),
    displayName: name,
    usageLimits: {
      checkedAt: "2026-01-01T00:00:00Z",
      windows: [
        {
          id: "gemini-5h",
          kind: "session",
          label: "Session",
          usedPercent: 0,
          ...(expired ? { resetsAt: "2025-12-31T23:59:00Z" } : {}),
        },
        {
          id: "gemini-weekly",
          kind: "weekly",
          label: "Weekly",
          usedPercent: weeklyUsed,
          resetsAt: "2026-01-03T00:00:00Z",
        },
        { id: "3p-5h", kind: "session", label: "Claude and GPT session", usedPercent: 0 },
        {
          id: "3p-weekly",
          kind: "weekly",
          label: "Claude and GPT weekly",
          usedPercent: 40,
          resetsAt: "2026-01-03T00:00:00Z",
        },
      ],
    },
  };
}

it.each([false, true])("shows genuine availability with both hard-blocked=%s", async (both) => {
  const previous = getClientSettings();
  using cleanup = new DisposableStack();
  cleanup.defer(() => __setClientSettingsForTests(previous));
  __setClientSettingsForTests({ ...previous, usageLimitsShowUsed: false });
  const providers = [antigravity("A1", both ? 100 : 99.6, both), antigravity("A2", 100)];
  await using screen = await render(
    <RegistryContext.Provider value={appAtomRegistry}>
      <UsageLimitsPooled
        now={now}
        presentations={
          new Map([
            [
              EnvironmentId.make("primary"),
              { entry: { target: { label: "Local" } }, serverConfig: { providers } },
            ],
          ])
        }
      />
    </RegistryContext.Provider>,
  );
  const a2 = screen.getByRole("button", { name: /A2: 100% left.*Unavailable/ }).first();
  await expect.element(a2).toBeVisible();
  expect(a2.element().getAttribute("data-quota-blocked")).toBe("true");
  if (both) {
    const a1 = screen.getByRole("button", { name: /A1: 100% left.*Unavailable/ }).first();
    await expect.element(a1).toBeVisible();
    expect(a1.element().getAttribute("data-quota-stale")).toBe("true");
    await a1.hover();
    const panel = () => page.getByRole("dialog").query()?.querySelector("[data-current]");
    await vi.waitFor(() => expect(panel()?.textContent).toContain("Outdated"));
    await vi.waitFor(() => expect(panel()?.textContent).toContain("Weekly"));
  } else {
    await expect
      .element(screen.getByRole("button", { name: /A1: <1% left/ }).first())
      .toBeVisible();
  }
  const independent = screen.getByRole("button", { name: /^A1: 100% left$/ }).first();
  await expect.element(independent).toBeVisible();
  expect(independent.element().getAttribute("data-quota-blocked")).toBeNull();
});
