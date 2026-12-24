import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts/providerInstance";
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
  it("keeps the policy control available before cache telemetry arrives when supported", () => {
    expect(resolveThreadRowCachePlan(makeThread(false), { policySupported: true })).toEqual({
      hud: null,
      showPolicyControl: true,
    });
  });

  it("returns null when a thread has neither cache telemetry nor policy support", () => {
    expect(resolveThreadRowCachePlan(makeThread(false), { policySupported: false })).toBeNull();
  });

  it("returns null for preview rows without cache telemetry even when policy is supported", () => {
    expect(
      resolveThreadRowCachePlan(makeThread(false), { preview: true, policySupported: true }),
    ).toBeNull();
  });

  it("enables both readout and policy control for live cached rows when supported", () => {
    expect(resolveThreadRowCachePlan(makeThread(true), { policySupported: true })).toEqual({
      hud: cacheHud,
      showPolicyControl: true,
    });
  });

  it("shows only the readout when cache telemetry exists but policy control is unsupported", () => {
    expect(resolveThreadRowCachePlan(makeThread(true), { policySupported: false })).toEqual({
      hud: cacheHud,
      showPolicyControl: false,
    });
  });

  it("suppresses the live policy control for layout preview rows", () => {
    expect(
      resolveThreadRowCachePlan(makeThread(true), { preview: true, policySupported: true }),
    ).toEqual({
      hud: cacheHud,
      showPolicyControl: false,
    });
  });
});
