import {
  EnvironmentId,
  ProviderDriverKind,
  ProviderInstanceId,
  ThreadId,
} from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { resolveThreadRowCachePlan } from "./forkThreadRowCacheLogic";

const cacheHud = {
  driver: ProviderDriverKind.make("claudeAgent"),
  basis: "reported" as const,
  ttlMs: 3_600_000,
  usage: {
    usedTokens: 132_000,
    maxTokens: 200_000,
    inputTokens: 125_000,
    cachedInputTokens: 120_000,
    updatedAt: "2026-06-02T11:56:00.000Z",
  },
};

function makeThread(withCache: boolean) {
  return {
    environmentId: EnvironmentId.make("local"),
    id: ThreadId.make("thread-1"),
    cacheHud: withCache ? cacheHud : null,
    modelSelection: { instanceId: ProviderInstanceId.make("claude"), model: "claude" },
  };
}

describe("resolveThreadRowCachePlan", () => {
  it("returns null when a thread has no cache HUD so empty lines can collapse", () => {
    expect(resolveThreadRowCachePlan(makeThread(false))).toBeNull();
  });

  it("enables both readout and policy control for live cached rows", () => {
    expect(resolveThreadRowCachePlan(makeThread(true))).toEqual({
      hud: cacheHud,
      showPolicyControl: true,
    });
  });

  it("suppresses the live policy control for layout preview rows", () => {
    expect(resolveThreadRowCachePlan(makeThread(true), true)).toEqual({
      hud: cacheHud,
      showPolicyControl: false,
    });
  });
});
