import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ProviderQuotaPlanOverride } from "@t3tools/contracts/fork/forkQuotaPlan";
import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import type { ServerProviderUsageWindow } from "@t3tools/contracts/providerUsageLimits";
import type { ServerProvider } from "@t3tools/contracts/server";
import { describe, expect, it } from "vite-plus/test";

import {
  describeAccountQuotaPlan,
  formatQuotaWeight,
  QUOTA_PLAN_CUSTOM_PRESET,
  quotaPlanPresetsForDriver,
  resolveQuotaPlanOverride,
} from "./forkQuotaPlan.ts";
import {
  collectLimitAccounts,
  collectLimitPools,
  type LimitAccount,
  type LimitPresentations,
} from "./usageLimits.ts";

import { usageLimitLedger } from "./usageLimitLedger.ts";

const NOW = Date.parse("2026-12-07T15:00:00Z");

function makeAccount(
  driver: string,
  key: string,
  windows: readonly ServerProviderUsageWindow[],
  extra: Partial<LimitAccount> = {},
): LimitAccount {
  return {
    key,
    driver: ProviderDriverKind.make(driver),
    displayName: key,
    email: undefined,
    plan: undefined,
    accentColor: undefined,
    environments: [],
    sourceLabel: null,
    redeem: null,
    limits: { checkedAt: "2026-12-07T14:59:00Z", windows },
    ...extra,
  };
}

function makeNativeProvider(input: {
  readonly instanceId: string;
  readonly driver: string;
  readonly displayName: string;
  readonly accentColor?: string;
  readonly fingerprint: string;
  readonly checkedAt?: string;
}): ServerProvider {
  return {
    instanceId: ProviderInstanceId.make(input.instanceId),
    driver: ProviderDriverKind.make(input.driver),
    displayName: input.displayName,
    ...(input.accentColor ? { accentColor: input.accentColor } : {}),
    enabled: true,
    installed: true,
    version: "1.5.23",
    status: "ready",
    auth: { status: "authenticated", type: "oauth-personal", label: "Google account" },
    checkedAt: input.checkedAt ?? "2026-12-07T14:59:00Z",
    models: [],
    slashCommands: [],
    skills: [],
    usageLimits: {
      checkedAt: input.checkedAt ?? "2026-12-07T14:59:00Z",
      credentialFingerprint: input.fingerprint,
      windows: [
        {
          id: "gemini-weekly",
          kind: "weekly",
          label: "Gemini Models · Weekly",
          usedPercent: 4,
          resetsAt: "2026-12-13T14:12:00Z",
          windowDurationMins: 7 * 24 * 60,
        },
      ],
    },
  };
}

describe("forkQuotaPlan", () => {
  it("defines Free (1x), AI Pro (5x), and AI Ultra (20x) presets for Antigravity", () => {
    expect(quotaPlanPresetsForDriver("antigravity")).toEqual([
      { id: "free", label: "Free", weight: 1 },
      { id: "ai-pro", label: "AI Pro", weight: 5 },
      { id: "ai-ultra", label: "AI Ultra", weight: 20 },
    ]);
    expect(formatQuotaWeight(5)).toBe("5x");
    expect(formatQuotaWeight(2.5)).toBe("2.5x");
    expect(formatQuotaWeight(0.001)).toBe("0.001x");
    expect(formatQuotaWeight(0.0025)).toBe("0.0025x");
    expect(quotaPlanPresetsForDriver("constructor")).toEqual([]);
    expect(quotaPlanPresetsForDriver("toString")).toEqual([]);
    expect(quotaPlanPresetsForDriver("__proto__")).toEqual([]);
    expect(
      resolveQuotaPlanOverride("antigravity", { preset: QUOTA_PLAN_CUSTOM_PRESET, weight: 7.5 }),
    ).toEqual({
      label: "Custom",
      weight: 7.5,
      isCustom: true,
    });
    expect(
      resolveQuotaPlanOverride("antigravity", { preset: QUOTA_PLAN_CUSTOM_PRESET, weight: 0 }),
    ).toBeNull();
  });

  it("weights both 5-hour and weekly Antigravity totals using manual plan overrides", () => {
    const a1 = makeAccount(
      "antigravity",
      "A1",
      [
        { id: "gemini-5h", kind: "session", label: "Gemini · 5-hour", usedPercent: 10 },
        { id: "gemini-weekly", kind: "weekly", label: "Gemini · Weekly", usedPercent: 4 },
      ],
      { quotaPlan: { preset: "ai-pro" } },
    );
    const a2 = makeAccount(
      "antigravity",
      "A2",
      [
        { id: "gemini-5h", kind: "session", label: "Gemini · 5-hour", usedPercent: 70 },
        { id: "gemini-weekly", kind: "weekly", label: "Gemini · Weekly", usedPercent: 98 },
      ],
      { quotaPlan: { preset: "free" } },
    );
    const [pool] = collectLimitPools([a1, a2], NOW);
    // 5-hour: (5 * 90% + 1 * 30%) / 6 = 80%.
    expect(pool?.windows.find((window) => window.id === "gemini-5h")?.remainingPercent).toBe(80);
    // Weekly: (5 * 96% + 1 * 2%) / 6 = 80.33% -> 80%.
    expect(pool?.windows.find((window) => window.id === "gemini-weekly")?.remainingPercent).toBe(
      80,
    );
    expect(
      usageLimitLedger(pool!, NOW).columns.map(({ weighted, remaining }) => [weighted, remaining]),
    ).toEqual([
      [true, 80],
      [true, 80],
    ]);
  });

  it("treats an unoverridden peer as 1x when another account has a manual override", () => {
    const a1 = makeAccount(
      "antigravity",
      "A1",
      [{ id: "gemini-weekly", kind: "weekly", label: "Gemini · Weekly", usedPercent: 0 }],
      { quotaPlan: { preset: "ai-ultra" } },
    );
    const a2 = makeAccount("antigravity", "A2", [
      { id: "gemini-weekly", kind: "weekly", label: "Gemini · Weekly", usedPercent: 100 },
    ]);
    const [pool] = collectLimitPools([a1, a2], NOW);
    // (20 * 100% + 1 * 0%) / 21 = 95.24% -> 95%.
    expect(pool?.windows[0]?.remainingPercent).toBe(95);
  });

  it("supports custom numeric weights and describes manual overrides cleanly", () => {
    const custom: ProviderQuotaPlanOverride = { preset: QUOTA_PLAN_CUSTOM_PRESET, weight: 3 };
    const a1 = makeAccount(
      "antigravity",
      "A1",
      [{ id: "3p-weekly", kind: "weekly", label: "Claude and GPT · Weekly", usedPercent: 60 }],
      { quotaPlan: custom },
    );
    const a2 = makeAccount(
      "antigravity",
      "A2",
      [{ id: "3p-weekly", kind: "weekly", label: "Claude and GPT · Weekly", usedPercent: 0 }],
      { quotaPlan: { preset: "free" } },
    );
    const [pool] = collectLimitPools([a1, a2], NOW);
    // (3 * 40% + 1 * 100%) / 4 = 55%.
    expect(pool?.windows[0]?.remainingPercent).toBe(55);
    expect(describeAccountQuotaPlan(a1)).toEqual({
      label: "Custom",
      weight: 3,
      isManual: true,
    });
    expect(
      describeAccountQuotaPlan(
        makeAccount("antigravity", "A3", [], { quotaPlan: { preset: "ai-ultra" } }),
      ),
    ).toEqual({
      label: "AI Ultra",
      weight: 20,
      isManual: true,
    });
  });

  it("prefers the primary environment's accentColor and quotaPlan in any order", () => {
    const remoteEnv = EnvironmentId.make("env-remote-a");
    const primaryEnv = EnvironmentId.make("env-primary-z");
    const remoteEntry = {
      entry: { target: { label: "GWDG", _tag: "RemoteConnectionTarget" } },
      serverConfig: {
        providers: [
          makeNativeProvider({
            instanceId: "antigravity",
            driver: "antigravity",
            displayName: "A1",
            accentColor: "#ff6600",
            fingerprint: "antigravity-google-email:same",
          }),
        ],
        settings: {
          providerInstances: {
            [ProviderInstanceId.make("antigravity")]: {
              quotaPlan: { preset: "free" },
            },
          },
        },
      },
    };
    const primaryEntry = {
      entry: { target: { label: "Mac", _tag: "PrimaryConnectionTarget" } },
      serverConfig: {
        providers: [
          makeNativeProvider({
            instanceId: "antigravity",
            driver: "antigravity",
            displayName: "A1",
            accentColor: "#345bb2",
            fingerprint: "antigravity-google-email:same",
          }),
        ],
        settings: {
          providerInstances: {
            [ProviderInstanceId.make("antigravity")]: {
              quotaPlan: { preset: "ai-ultra" },
            },
          },
        },
      },
    };

    const remoteFirst: LimitPresentations = new Map([
      [remoteEnv, remoteEntry],
      [primaryEnv, primaryEntry],
    ]);
    const primaryFirst: LimitPresentations = new Map([
      [primaryEnv, primaryEntry],
      [remoteEnv, remoteEntry],
    ]);

    for (const presentations of [remoteFirst, primaryFirst]) {
      const [account] = collectLimitAccounts(presentations);
      expect(account?.accentColor).toBe("#345bb2");
      expect(account?.quotaPlan).toEqual({ preset: "ai-ultra" });
    }
  });

  it("picks accentColor deterministically across remotes regardless of map order", () => {
    const envA = EnvironmentId.make("env-a");
    const envB = EnvironmentId.make("env-b");
    const makeEntry = (label: string, accentColor: string) => ({
      entry: { target: { label, _tag: "RemoteConnectionTarget" } },
      serverConfig: {
        providers: [
          makeNativeProvider({
            instanceId: "antigravity",
            driver: "antigravity",
            displayName: "A2",
            accentColor,
            fingerprint: "antigravity-google-email:shared",
          }),
        ],
      },
    });

    const ab: LimitPresentations = new Map([
      [envA, makeEntry("Host A", "#11aa44")],
      [envB, makeEntry("Host B", "#ee7700")],
    ]);
    const ba: LimitPresentations = new Map([
      [envB, makeEntry("Host B", "#ee7700")],
      [envA, makeEntry("Host A", "#11aa44")],
    ]);

    expect(collectLimitAccounts(ab)[0]?.accentColor).toBe("#11aa44");
    expect(collectLimitAccounts(ba)[0]?.accentColor).toBe("#11aa44");
  });

  it("lets primary Auto clear a remote quotaPlan override in both connection orders", () => {
    const remoteEnv = EnvironmentId.make("env-remote-a");
    const primaryEnv = EnvironmentId.make("env-primary-z");
    const remoteEntry = {
      entry: { target: { label: "GWDG", _tag: "RemoteConnectionTarget" } },
      serverConfig: {
        providers: [
          makeNativeProvider({
            instanceId: "antigravity",
            driver: "antigravity",
            displayName: "A1",
            fingerprint: "antigravity-google-email:same",
          }),
        ],
        settings: {
          providerInstances: {
            [ProviderInstanceId.make("antigravity")]: {
              quotaPlan: { preset: "ai-ultra" },
            },
          },
        },
      },
    };
    const primaryAutoEntry = {
      entry: { target: { label: "Mac", _tag: "PrimaryConnectionTarget" } },
      serverConfig: {
        providers: [
          makeNativeProvider({
            instanceId: "antigravity",
            driver: "antigravity",
            displayName: "A1",
            fingerprint: "antigravity-google-email:same",
          }),
        ],
        settings: {
          providerInstances: {
            [ProviderInstanceId.make("antigravity")]: {},
          },
        },
      },
    };

    const remoteFirst: LimitPresentations = new Map([
      [remoteEnv, remoteEntry],
      [primaryEnv, primaryAutoEntry],
    ]);
    const primaryFirst: LimitPresentations = new Map([
      [primaryEnv, primaryAutoEntry],
      [remoteEnv, remoteEntry],
    ]);

    for (const presentations of [remoteFirst, primaryFirst]) {
      const [account] = collectLimitAccounts(presentations);
      expect(account?.quotaPlan).toBeUndefined();
      // With Auto restored on primary, A1 (96% left) and A2 (2% left) average 1:1 to 49%.
      const a2 = makeAccount("antigravity", "A2", [
        { id: "gemini-weekly", kind: "weekly", label: "Gemini Models · Weekly", usedPercent: 98 },
      ]);
      const [pool] = collectLimitPools([account!, a2], NOW);
      expect(pool?.windows[0]?.remainingPercent).toBe(49);
    }
  });
});
