import type { OrchestrationV2CacheHud } from "@t3tools/contracts/orchestrationV2";
import type { ServerProviderUsageWindow } from "@t3tools/contracts/providerUsageLimits";
import { presentCacheHud } from "@t3tools/shared/cacheHud";
import { formatResetsIn } from "@t3tools/shared/usageLimitsCopy";
import { mSource, msg, type M } from "gt-i18n";

/** When the cache the last request read or wrote runs out, or null without a known lifetime. */
export function cacheHudExpiryMs(hud: OrchestrationV2CacheHud | null | undefined): number | null {
  if (hud?.ttlMs === undefined) return null;
  const reused = (hud.usage.cachedInputTokens ?? 0) > 0 || (hud.usage.cacheCreationTokens ?? 0) > 0;
  return reused ? Date.parse(hud.usage.updatedAt) + hud.ttlMs : null;
}

/** apps/mobile's HUD quota line: `5h 62% ↻ 2h 10m` and `Week 91%` for the thread's model. */
export function cacheHudUsageWindowTexts(
  windows: ReadonlyArray<ServerProviderUsageWindow> | undefined,
  nowMs: number,
  resolve: M = mSource,
): ReadonlyArray<{ readonly id: string; readonly text: string }> {
  return (windows ?? [])
    .filter((window) => window.kind === "session" || window.kind === "weekly")
    .map((window) => {
      const label =
        window.kind === "weekly"
          ? resolve(msg({ context: "weekly usage window" })`Week`)
          : window.windowDurationMins === 300
            ? "5h"
            : window.label;
      const left = Math.max(0, 100 - Math.round(window.usedPercent));
      const reset = formatResetsIn(window, nowMs, resolve, "refill");
      return { id: window.id, text: `${label} ${left}%${reset ? ` ${reset}` : ""}` };
    });
}

/** The context menu's first line: `120,000 / 200,000 tokens · 60% used`. */
export function contextUsageSummary(hud: OrchestrationV2CacheHud): string {
  const percent = presentCacheHud(hud, 0).contextPercentage;
  const used = hud.usage.usedTokens.toLocaleString();
  const max = hud.usage.maxTokens?.toLocaleString() ?? "unknown";
  return `${used} / ${max} tokens${percent === null ? "" : ` · ${percent}% used`}`;
}
