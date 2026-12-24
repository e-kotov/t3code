import type { OrchestrationV2CacheHud } from "@t3tools/contracts/orchestrationV2";
import { ProviderDriverKind } from "@t3tools/contracts/providerInstance";
import * as DateTime from "effect/DateTime";

import type { PreviewStatus } from "./threadRowPreviewThreads.ts";

const HOUR_MS = 60 * 60_000;

function updatedAtIso(now: number, minutesAgo: number) {
  return DateTime.formatIso(DateTime.makeUnsafe(now - minutesAgo * 60_000));
}

export function samplePreviewCacheHud(now: number): OrchestrationV2CacheHud {
  return {
    driver: ProviderDriverKind.make("claudeAgent"),
    basis: "reported",
    ttlMs: HOUR_MS,
    usage: {
      usedTokens: 132_000,
      maxTokens: 200_000,
      inputTokens: 125_000,
      cachedInputTokens: 120_000,
      updatedAt: updatedAtIso(now, 4),
    },
  };
}

export function previewThreadCacheHud(
  status: PreviewStatus,
  now: number,
): OrchestrationV2CacheHud | null {
  switch (status) {
    case "working":
      return samplePreviewCacheHud(now);
    case "input":
      return {
        driver: ProviderDriverKind.make("claudeAgent"),
        basis: "reported",
        ttlMs: HOUR_MS,
        usage: {
          usedTokens: 96_000,
          maxTokens: 200_000,
          inputTokens: 95_000,
          cachedInputTokens: 84_000,
          updatedAt: updatedAtIso(now, 57),
        },
      };
    case "done":
      return {
        driver: ProviderDriverKind.make("codex"),
        basis: "estimated",
        ttlMs: HOUR_MS,
        usage: {
          usedTokens: 70_000,
          maxTokens: 200_000,
          inputTokens: 66_000,
          cachedInputTokens: 62_000,
          updatedAt: updatedAtIso(now, 18),
        },
      };
    case "approval":
      return {
        driver: ProviderDriverKind.make("claudeAgent"),
        basis: "reported",
        ttlMs: HOUR_MS,
        usage: {
          usedTokens: 48_000,
          maxTokens: 200_000,
          inputTokens: 45_000,
          cachedInputTokens: 0,
          updatedAt: updatedAtIso(now, 12),
        },
      };
    case "waiting":
      return {
        driver: ProviderDriverKind.make("claudeAgent"),
        basis: "reported",
        ttlMs: HOUR_MS,
        usage: {
          usedTokens: 124_000,
          maxTokens: 200_000,
          inputTokens: 120_000,
          cachedInputTokens: 110_000,
          updatedAt: updatedAtIso(now, 9),
        },
      };
    case "woke":
    case "failed":
    case "idle":
      return null;
  }
}
