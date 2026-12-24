import type { OrchestrationV2CacheHud } from "@t3tools/contracts/orchestrationV2";
import type { ServerProviderUsageWindow } from "@t3tools/contracts/providerUsageLimits";
import { describe, expect, it } from "@effect/vitest";

import {
  cacheHudExpiryMs,
  cacheHudUsageWindowTexts,
  contextUsageSummary,
} from "./forkCacheHudText.ts";

const NOW_MS = Date.parse("2026-06-02T12:00:00.000Z");

const hud = (usage: Record<string, unknown>, ttlMs?: number) =>
  ({
    driver: "claudeAgent",
    basis: "reported",
    ...(ttlMs === undefined ? {} : { ttlMs }),
    usage: {
      usedTokens: 120_000,
      maxTokens: 200_000,
      updatedAt: "2026-06-02T11:30:00.000Z",
      ...usage,
    },
  }) as unknown as OrchestrationV2CacheHud;

const usageWindow = (patch: Partial<ServerProviderUsageWindow>) =>
  ({
    id: "session",
    kind: "session",
    label: "Session",
    usedPercent: 38.4,
    windowDurationMins: 300,
    ...patch,
  }) as ServerProviderUsageWindow;

describe("cache HUD text", () => {
  it("expires only a cache the last request read or wrote", () => {
    expect(cacheHudExpiryMs(hud({ cachedInputTokens: 10 }, 3_600_000))).toBe(
      Date.parse("2026-06-02T12:30:00.000Z"),
    );
    expect(cacheHudExpiryMs(hud({ cacheCreationTokens: 5 }, 300_000))).toBe(
      Date.parse("2026-06-02T11:35:00.000Z"),
    );
    expect(cacheHudExpiryMs(hud({ cachedInputTokens: 0 }, 3_600_000))).toBeNull();
    expect(cacheHudExpiryMs(hud({ cachedInputTokens: 10 }))).toBeNull();
    expect(cacheHudExpiryMs(null)).toBeNull();
  });

  it("shows the 5-hour and weekly windows as percent left, and skips other windows", () => {
    const texts = cacheHudUsageWindowTexts(
      [
        usageWindow({}),
        usageWindow({ id: "weekly", kind: "weekly", label: "Weekly", usedPercent: 9 }),
        usageWindow({ id: "monthly", kind: "monthly" }),
        usageWindow({ id: "daily", label: "Daily", windowDurationMins: 1440, usedPercent: 120 }),
      ],
      NOW_MS,
    );
    expect(texts).toEqual([
      { id: "session", text: "5h 62%" },
      { id: "weekly", text: "Week 91%" },
      { id: "daily", text: "Daily 0%" },
    ]);
  });

  it("spells out context use for the compaction menu", () => {
    expect(contextUsageSummary(hud({ cachedInputTokens: 10 }))).toBe(
      `${(120_000).toLocaleString()} / ${(200_000).toLocaleString()} tokens · 60% used`,
    );
    expect(contextUsageSummary(hud({ maxTokens: undefined }))).toBe(
      `${(120_000).toLocaleString()} / unknown tokens`,
    );
  });
});
