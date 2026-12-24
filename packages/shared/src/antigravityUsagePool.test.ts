import { ProviderDriverKind } from "@t3tools/contracts/providerInstance";
import type { ServerProviderUsageWindow } from "@t3tools/contracts/providerUsageLimits";
import { describe, expect, it } from "vite-plus/test";

import { orderAntigravityUsageWindows } from "./antigravityUsagePool.ts";
import { collectLimitPools, displayLimitWindows, type LimitAccount } from "./usageLimits.ts";

const now = Date.parse("2026-12-04T12:00:00Z");

function account(
  driver: string,
  key: string,
  windows: readonly ServerProviderUsageWindow[],
): LimitAccount {
  return {
    key,
    driver: ProviderDriverKind.make(driver),
    displayName: null,
    email: undefined,
    plan: undefined,
    accentColor: undefined,
    environments: [],
    sourceLabel: null,
    redeem: null,
    limits: { checkedAt: "2026-12-04T11:59:00Z", windows },
  };
}

// The server sorts by kind, then id, so agy's Claude and GPT bucket ("3p-") arrives before Gemini.
const serverOrder: readonly ServerProviderUsageWindow[] = [
  { id: "3p-5h", kind: "session", label: "Claude and GPT models · 5-hour", usedPercent: 0 },
  { id: "gemini-5h", kind: "session", label: "Gemini Models · 5-hour", usedPercent: 40 },
  { id: "3p-weekly", kind: "weekly", label: "Claude and GPT models · Weekly", usedPercent: 10 },
  { id: "gemini-weekly", kind: "weekly", label: "Gemini Models · Weekly", usedPercent: 60 },
];

describe("Antigravity usage window order", () => {
  it("pools Gemini's windows above Claude and GPT on the full Usage page", () => {
    const pools = collectLimitPools(
      [account("antigravity", "first", serverOrder), account("antigravity", "second", serverOrder)],
      now,
    );

    expect(displayLimitWindows(pools[0]!).map((window) => window.id)).toEqual([
      "gemini-5h",
      "gemini-weekly",
      "3p-5h",
      "3p-weekly",
    ]);
  });

  it("orders one account's windows the same way", () => {
    expect(orderAntigravityUsageWindows(serverOrder).map((window) => window.label)).toEqual([
      "Gemini Models · 5-hour",
      "Gemini Models · Weekly",
      "Claude and GPT models · 5-hour",
      "Claude and GPT models · Weekly",
    ]);
  });

  it("keeps other providers' windows in their pooled order", () => {
    const windows: readonly ServerProviderUsageWindow[] = [
      { id: "five_hour", kind: "session", label: "5-hour", usedPercent: 0 },
      { id: "seven_day", kind: "weekly", label: "Weekly", usedPercent: 0 },
      { id: "seven_day_opus", kind: "weekly", label: "Opus · Weekly", usedPercent: 0 },
    ];
    const [pool] = collectLimitPools([account("claudeAgent", "claude", windows)], now);

    expect(displayLimitWindows(pool!).map((window) => window.id)).toEqual([
      "five_hour",
      "seven_day",
      "seven_day_opus",
    ]);
  });
});
