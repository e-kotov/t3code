import { ProviderThreadId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { OrchestrationV2CacheHud } from "@t3tools/contracts/orchestrationV2";
import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { describe, expect, it } from "@effect/vitest";
import * as DateTime from "effect/DateTime";
import "./testing/i18n.ts";

import {
  cacheHudQuotaForModel,
  cacheHudSupportsWarming,
  cacheHudUsageWindows,
  cacheWarmingState,
  deriveCacheHud,
  focusedCacheHud,
  describeCacheHud,
  describeUsageWindows,
  hotCacheThreadIds,
  latestCompletedCompactionAt,
  LEGACY_CODEX_CACHE_WARM_AFTER_MINUTES,
  nextCacheWarmExpiry,
  presentCacheHud,
  resolveCodexCacheWarmAfterMinutes,
  supportsCodexCacheWarmAfter,
} from "./cacheHud.ts";

const updatedAt = "2026-10-13T08:00:00.000Z";
const start = Date.parse(updatedAt);

function localClock(ms: number) {
  // oxlint-disable-next-line effecttsgo/global-date -- Expected text uses the device local timezone, as the code does.
  const date = new Date(ms);
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function hud(overrides: Partial<OrchestrationV2CacheHud> = {}): OrchestrationV2CacheHud {
  return {
    driver: ProviderDriverKind.make("claudeAgent"),
    basis: "reported",
    ttlMs: 60 * 60_000,
    usage: {
      updatedAt,
      usedTokens: 140_000,
      maxTokens: 200_000,
      inputTokens: 123_000,
      cachedInputTokens: 123_000,
    },
    ...overrides,
  };
}

describe("deriveCacheHud", () => {
  it("estimates one hour for scoped Antigravity Neon usage", () => {
    const driver = ProviderDriverKind.make("antigravity");
    const instanceId = ProviderInstanceId.make("antigravity");
    const request = { ...hud().usage, cacheScopeKey: "antigravity:gemini-4-neon" };
    const neon = deriveCacheHud(driver, [request], { instanceId, model: "gemini-4-neon" });
    expect(neon).toMatchObject({ basis: "estimated", ttlMs: 60 * 60_000 });
    expect(presentCacheHud(neon!, start + 60 * 60_000).state).toBe("unknown");

    const candidate = { id: ThreadId.make("neon"), cacheHud: neon, archivedAt: null };
    expect(hotCacheThreadIds([candidate], start + 54 * 60_000, 115, 50)).toEqual([candidate.id]);
    expect(nextCacheWarmExpiry([candidate], start, 115, 50)).toBe(start + 55 * 60_000);
    expect(hotCacheThreadIds([candidate], start + 55 * 60_000, 115, 50)).toEqual([]);
    expect(hotCacheThreadIds([candidate], start, 115)).toEqual([]);

    expect(
      deriveCacheHud(driver, [{ ...request, cacheScopeKey: "antigravity:gemini-4-hydrogen" }], {
        instanceId,
        model: "gemini-4-hydrogen",
      }),
    ).toMatchObject({ basis: "unknown" });
  });

  it("estimates the Neon orchestrator only when Neon served it, and never warms it", () => {
    const driver = ProviderDriverKind.make("antigravity");
    const model = "gemini-pro-orchestrator-neon";
    const selection = { instanceId: ProviderInstanceId.make("antigravity"), model };
    const request = { ...hud().usage, cacheScopeKey: `antigravity:${model}` };
    const served = (servedModel?: string) =>
      deriveCacheHud(driver, [{ ...request, servedModel }], selection)!;

    const onNeon = served(model);
    expect(onNeon).toEqual({ driver, usage: request, ttlMs: 60 * 60_000, basis: "estimated" });
    expect(served("gemini-flash-worker-agy")).toEqual({ driver, usage: request, basis: "unknown" });
    expect(served()).toEqual({ driver, usage: request, basis: "unknown" });

    expect(cacheHudSupportsWarming(onNeon)).toBe(false);
    const candidate = { id: ThreadId.make("orchestrator"), cacheHud: onNeon, archivedAt: null };
    expect(hotCacheThreadIds([candidate], start, 115, 50)).toEqual([]);
  });

  it.each([
    [102_152, 101_760, 25_656, "26k/475k"],
    [231_901, 13_312, 25_411, "25k/475k"],
  ])(
    "updates a %i-token context after compaction without refreshing the cache",
    (usedTokens, cachedInputTokens, compactedTokens, contextText) => {
      const selection = { instanceId: ProviderInstanceId.make("codex"), model: "gpt-6.1-sol" };
      const request = {
        updatedAt,
        usedTokens,
        maxTokens: 475_000,
        inputTokens: usedTokens - 5,
        cachedInputTokens,
        cacheScopeKey: "codex:gpt-6.1-sol",
      };
      const compacted = {
        ...request,
        updatedAt: "2026-10-13T08:30:00.000Z",
        usedTokens: compactedTokens,
        inputTokens: 0,
        cachedInputTokens: 0,
      };
      const before = deriveCacheHud(ProviderDriverKind.make("codex"), [request], selection)!;
      const after = deriveCacheHud(
        ProviderDriverKind.make("codex"),
        [compacted, request],
        selection,
        compacted.updatedAt,
      )!;
      expect(after.usage).toEqual({ ...request, usedTokens: compactedTokens });
      const now = start + 40 * 60_000;
      expect(presentCacheHud(after, now).contextText).toBe(contextText);
      expect(presentCacheHud(after, now).cacheText).toBe(presentCacheHud(before, now).cacheText);
      expect(presentCacheHud(after, now).remainingMs).toBe(20 * 60_000);
      expect(presentCacheHud(after, start + 60 * 60_000).state).toBe("unknown");
      const resumed = {
        ...request,
        updatedAt: "2026-10-13T08:40:00.000Z",
        usedTokens: compactedTokens + 5,
        inputTokens: compactedTokens,
        cachedInputTokens: 0,
      };
      expect(
        deriveCacheHud(ProviderDriverKind.make("codex"), [request, compacted, resumed], selection)
          ?.usage,
      ).toEqual(resumed);
    },
  );

  it("shows a context-only report without inventing a cache miss or lifetime", () => {
    const selection = { instanceId: ProviderInstanceId.make("codex"), model: "gpt-6.1-sol" };
    const report = {
      updatedAt,
      usedTokens: 25_656,
      maxTokens: 475_000,
      inputTokens: 0,
      cachedInputTokens: 0,
      cacheScopeKey: "codex:gpt-6.1-sol",
    };
    const result = deriveCacheHud(ProviderDriverKind.make("codex"), [report], selection);
    expect(result).not.toBeNull();
    const view = presentCacheHud(result!, start);
    expect(view.contextText).toBe("26k/475k");
    expect(view.cacheText).toBe("? ⇣?");
    expect(view.state).toBe("unknown");
    expect(view.remainingMs).toBeNull();
  });

  it("keeps Codex's one-hour estimate despite earlier misses and becomes unknown at that boundary", () => {
    const selection = { instanceId: ProviderInstanceId.make("codex"), model: "gpt-6.1-sol" };
    const reports = ["00", "05", "10", "15", "20", "25", "30"].map((minute, i) => ({
      updatedAt: `2026-10-13T08:${minute}:00.000Z`,
      usedTokens: 12_000,
      inputTokens: 12_000,
      cachedInputTokens: i % 2 === 0 ? 10_000 : 0,
      cacheScopeKey: "codex:gpt-6.1-sol",
    }));
    const result = deriveCacheHud(ProviderDriverKind.make("codex"), reports, selection)!;
    expect(result.ttlMs).toBe(60 * 60_000);
    expect(result.basis).toBe("estimated");
    const lastReport = Date.parse(reports.at(-1)!.updatedAt);
    expect(presentCacheHud(result, lastReport + 40 * 60_000).state).toBe("hot");
    expect(presentCacheHud(result, lastReport + 55 * 60_000).state).toBe("expiring");
    expect(presentCacheHud(result, lastReport + 60 * 60_000).state).toBe("unknown");
    expect(describeCacheHud(result, lastReport + 60 * 60_000).cache).toBe(
      "Cache status unknown · estimate elapsed",
    );
    expect(describeCacheHud(result, lastReport + 60 * 60_000).lastRequest).toBe(
      "Last request: 83% from cache (10k)",
    );
    expect(presentCacheHud(result, lastReport).description).toContain("assumed one-hour window");
  });

  it("estimates Pi caches from the reported write or the OpenAI route, and never warms them", () => {
    const driver = ProviderDriverKind.make("pi");
    const derive = (model: string, promptCacheTtlMs?: number, scopedModel = model) =>
      deriveCacheHud(
        driver,
        [
          {
            ...hud().usage,
            cacheScopeKey: `pi:${scopedModel}`,
            ...(promptCacheTtlMs === undefined ? {} : { promptCacheTtlMs }),
          },
        ],
        { instanceId: ProviderInstanceId.make("pi"), model },
      );

    const claude = derive("anthropic/claude-opus-5-6", 5 * 60_000)!;
    expect(claude).toMatchObject({ basis: "estimated", ttlMs: 5 * 60_000 });
    expect(presentCacheHud(claude, start).description).toContain("assumed 5-minute window");
    // Pi may have refreshed the cache itself, so an elapsed estimate is unknown, not cold.
    expect(presentCacheHud(claude, start + 5 * 60_000).state).toBe("unknown");
    expect(cacheHudSupportsWarming(claude)).toBe(false);

    for (const model of ["openai/gpt-6.3-astra", "openai-api/openai-api/gpt-6.1-sol"]) {
      expect(derive(model)).toMatchObject({ basis: "estimated", ttlMs: 60 * 60_000 });
    }
    for (const model of ["saia/glm-5.3", "kiconnect/gpt-6-mitarbeitende"]) {
      expect(derive(model)?.basis).toBe("unknown");
    }
    // Another provider can report the same write fields without Anthropic's lifetimes.
    expect(derive("kiconnect/claude-custom", 5 * 60_000)?.basis).toBe("unknown");
    // A Claude lifetime does not carry over to the model selected next.
    expect(derive("openai/gpt-6.3-astra", 5 * 60_000, "anthropic/claude-opus-5-6")).toBeNull();
  });

  it("identifies Pi's default and older reports by the model that served them", () => {
    const driver = ProviderDriverKind.make("pi");
    const instanceId = ProviderInstanceId.make("pi");
    const claude = "anthropic/claude-opus-5-6";
    const astra = "openai/gpt-6.3-astra";
    const report = (
      servedModel: string | undefined,
      minute: number,
      promptCacheTtlMs?: number,
    ) => ({
      ...hud().usage,
      updatedAt: `2026-10-13T08:0${minute}:00.000Z`,
      cacheScopeKey: "pi:default",
      servedModel,
      ...(promptCacheTtlMs === undefined ? {} : { promptCacheTtlMs }),
    });
    const onDefault = (...reports: ReturnType<typeof report>[]) =>
      deriveCacheHud(driver, reports, { instanceId, model: "default" });
    const claudeWrite = report(claude, 1, 5 * 60_000);

    expect(onDefault(claudeWrite, report(claude, 2))?.ttlMs).toBe(5 * 60_000);
    expect(onDefault(claudeWrite, report(astra, 2))?.ttlMs).toBe(60 * 60_000);
    // A running turn has not named its model yet.
    expect(onDefault(claudeWrite, report(undefined, 2))?.basis).toBe("unknown");

    const older = { ...report(claude, 1), cacheScopeKey: undefined };
    expect(deriveCacheHud(driver, [older], { instanceId, model: astra })).toBeNull();
    expect(deriveCacheHud(driver, [older], { instanceId, model: claude })).toMatchObject({
      usage: { cachedInputTokens: 123_000 },
      basis: "unknown",
    });
  });

  it("marks pre-compaction context as compacted until post-compaction usage arrives", () => {
    const driver = ProviderDriverKind.make("antigravity");
    const selection = {
      instanceId: ProviderInstanceId.make("antigravity"),
      model: "gemini-4-neon",
    };
    const beforeCompaction = {
      updatedAt: "2026-10-13T08:00:00.000Z",
      usedTokens: 303_482,
      maxTokens: 1_048_576,
      inputTokens: 302_868,
      cachedInputTokens: 296_836,
      cacheCreationTokens: 0,
      cacheScopeKey: "antigravity:gemini-4-neon",
    };
    const compactedAt = "2026-10-13T08:05:00.000Z";
    const compacted = deriveCacheHud(driver, [beforeCompaction], selection, compactedAt)!;
    expect(compacted).toEqual({
      driver,
      usage: { usedTokens: 303_482, maxTokens: 1_048_576, updatedAt: beforeCompaction.updatedAt },
      basis: "unknown",
      compactedAt,
    });
    expect(presentCacheHud(compacted, Date.parse(compactedAt))).toMatchObject({
      state: "cold",
      cacheText: "❄ compacted",
      contextText: "was 303k",
      contextNote: "updates after next reply",
      contextPercentage: null,
    });
    expect(describeCacheHud(compacted, Date.parse(compactedAt)).context).toBe(
      "Context was 303k · updates after next reply",
    );

    // A live context-only update on the next turn updates context without reusing pre-compaction cache stats.
    const nextTurnLive = {
      updatedAt: "2026-10-13T08:06:00.000Z",
      usedTokens: 43_650,
      maxTokens: 1_048_576,
      inputTokens: 0,
      cacheScopeKey: "antigravity:gemini-4-neon",
    };
    expect(
      deriveCacheHud(driver, [beforeCompaction, nextTurnLive], selection, compactedAt),
    ).toEqual({
      driver,
      usage: {
        usedTokens: 43_650,
        maxTokens: 1_048_576,
        updatedAt: "2026-10-13T08:06:00.000Z",
      },
      basis: "unknown",
    });

    const nextTurnSettled = {
      updatedAt: "2026-10-13T08:07:00.000Z",
      usedTokens: 48_000,
      maxTokens: 1_048_576,
      inputTokens: 47_500,
      cachedInputTokens: 42_000,
      cacheCreationTokens: 0,
      cacheScopeKey: "antigravity:gemini-4-neon",
    };
    expect(
      deriveCacheHud(
        driver,
        [beforeCompaction, nextTurnLive, nextTurnSettled],
        selection,
        compactedAt,
      ),
    ).toEqual({
      driver,
      usage: nextTurnSettled,
      ttlMs: 60 * 60_000,
      basis: "estimated",
    });
  });
});

describe("describeCacheHud", () => {
  it("spells out a warm cache, the last request and context", () => {
    const details = describeCacheHud(hud(), start + 46 * 60_000);
    expect(details.state).toBe("hot");
    expect(details.cache).toBe(`Cache until ~${localClock(start + 3_600_000)} · 14 min left`);
    expect(details.lastRequest).toBe("Last request: 100% from cache (123k)");
    expect(details.context).toBe("Context 140k of 200k · 70%");
  });

  it("marks Codex lifetimes as estimates and shows cache writes", () => {
    const details = describeCacheHud(
      hud({
        driver: ProviderDriverKind.make("codex"),
        basis: "estimated",
        ttlMs: 60 * 60_000,
        usage: {
          updatedAt,
          usedTokens: 50_000,
          inputTokens: 40_000,
          cachedInputTokens: 10_000,
          cacheCreationTokens: 4_000,
        },
      }),
      start,
    );
    expect(details.cache).toBe(
      `Cache until ~${localClock(start + 3_600_000)} · 1 h left (estimate)`,
    );
    expect(details.lastRequest).toBe("Last request: 25% from cache (10k) · 4k written");
    expect(details.context).toBe("Context 50k");
  });

  it("distinguishes an expired cache, a missed request and an unknown lifetime", () => {
    expect(describeCacheHud(hud(), start + 2 * 3_600_000).cache).toBe(
      `Cache expired at ~${localClock(start + 3_600_000)}`,
    );
    const missed = describeCacheHud(
      hud({ usage: { ...hud().usage, cachedInputTokens: 0, cacheCreationTokens: 0 } }),
      start,
    );
    expect(missed.cache).toBe("Cache missed on the last request");
    const { ttlMs: _ttl, ...withoutTtl } = hud({ basis: "unknown" });
    expect(describeCacheHud(withoutTtl, start).cache).toBe("Cache lifetime unknown");
  });

  it("formats long remaining lifetimes in hours", () => {
    expect(describeCacheHud(hud(), start).cache).toContain("· 1 h left");
    expect(describeCacheHud(hud({ ttlMs: 90 * 60_000 }), start).cache).toContain(
      "· 1 h 30 min left",
    );
  });

  it("keeps a reported Codex miss cold after its estimate passes", () => {
    const missed = hud({
      driver: ProviderDriverKind.make("codex"),
      basis: "estimated",
      usage: { ...hud().usage, cachedInputTokens: 0 },
    });
    const details = describeCacheHud(missed, start + 2 * 3_600_000);
    expect(details.state).toBe("cold");
    expect(details.cache).toBe("Cache missed on the last request");
  });
});

describe("describeUsageWindows", () => {
  it("spells out session and weekly limits with their resets", () => {
    const rows = describeUsageWindows(
      [
        {
          id: "five_hour",
          kind: "session",
          label: "Session",
          usedPercent: 2.4,
          windowDurationMins: 300,
          resetsAt: "2026-10-13T10:21:00.000Z",
        },
        { id: "seven_day", kind: "weekly", label: "Weekly", usedPercent: 35 },
        { id: "seven_day_fable", kind: "weekly", label: "Weekly · Fable", usedPercent: 7 },
        { id: "monthly", kind: "monthly", label: "Monthly", usedPercent: 50 },
      ],
      start,
    );
    expect(rows.map((row) => row.text)).toEqual([
      "5-hour limit: 98% left · resets in 2h 21m",
      "Weekly: 65% left",
      "Weekly · Fable: 93% left",
    ]);
  });

  it("returns nothing when the provider reports no limits", () => {
    expect(describeUsageWindows(undefined, start)).toEqual([]);
  });
});

describe("hotCacheThreadIds", () => {
  it("keeps only unarchived Claude/Codex conversations with a warm cache", () => {
    const now = start + 10 * 60_000;
    const thread = (
      id: string,
      cacheHud: OrchestrationV2CacheHud | null,
      archivedAt: string | null = null,
    ) => ({
      id: ThreadId.make(id),
      cacheHud,
      archivedAt,
    });
    const ids = hotCacheThreadIds(
      [
        thread("claude", hud()),
        thread("codex", hud({ driver: ProviderDriverKind.make("codex"), basis: "estimated" })),
        thread("expired", hud({ ttlMs: 5 * 60_000 })),
        thread("archived", hud(), "2026-10-13T08:05:00.000Z"),
        thread("other-provider", hud({ driver: ProviderDriverKind.make("cursor") })),
        thread(
          "nothing-cached",
          hud({ usage: { updatedAt, usedTokens: 1, cachedInputTokens: 0 } }),
        ),
        thread("no-hud", null),
      ],
      now,
      115,
    );
    expect(ids).toEqual(["claude", "codex"]);
    // Idle 90 minutes: past the HUD's one-hour Codex estimate, before a 115-minute warm point.
    const idleCodex = [
      thread("codex", hud({ driver: ProviderDriverKind.make("codex"), basis: "estimated" })),
    ];
    expect(hotCacheThreadIds(idleCodex, start + 90 * 60_000, 115)).toEqual(["codex"]);
    expect(hotCacheThreadIds(idleCodex, start + 90 * 60_000, 55)).toEqual([]);
  });
});

describe("codex cache warm compatibility and expiry", () => {
  it("falls back to the legacy 55-minute window when the server lacks codexCacheWarmAfter", () => {
    expect(supportsCodexCacheWarmAfter(null)).toBe(false);
    expect(supportsCodexCacheWarmAfter({ environment: { capabilities: {} } })).toBe(false);
    expect(
      resolveCodexCacheWarmAfterMinutes({
        environment: { capabilities: {} },
        settings: { codexCacheWarmAfterMinutes: 115 },
      }),
    ).toBe(LEGACY_CODEX_CACHE_WARM_AFTER_MINUTES);

    expect(
      supportsCodexCacheWarmAfter({ environment: { capabilities: { codexCacheWarmAfter: true } } }),
    ).toBe(true);
    expect(
      resolveCodexCacheWarmAfterMinutes({
        environment: { capabilities: { codexCacheWarmAfter: true } },
        settings: { codexCacheWarmAfterMinutes: 175 },
      }),
    ).toBe(175);
  });

  it("computes the next future warm expiry and drops windows already past afterMs", () => {
    const start = Date.parse("2026-10-13T10:00:00Z");
    const codexThread = {
      id: ThreadId.make("codex"),
      archivedAt: null,
      cacheHud: hud({
        driver: ProviderDriverKind.make("codex"),
        basis: "estimated",
        ttlMs: 3_600_000,
        usage: { usedTokens: 1000, cachedInputTokens: 500, updatedAt: "2026-10-13T10:00:00Z" },
      }),
    };
    expect(nextCacheWarmExpiry([codexThread], start, 115)).toBe(start + 120 * 60_000);
    expect(nextCacheWarmExpiry([codexThread], start + 90 * 60_000, 55)).toBeNull();
  });
});

describe("cacheWarmingState", () => {
  const ids = [ThreadId.make("a"), ThreadId.make("b")];
  it("reports on, off or mixed across the given conversations", () => {
    expect(cacheWarmingState(ids, { a: true, b: true })).toBe("on");
    expect(cacheWarmingState(ids, { a: true })).toBe("mixed");
    expect(cacheWarmingState(ids, { c: true })).toBe("off");
    expect(cacheWarmingState(ids, undefined)).toBe("off");
    expect(cacheWarmingState([], {})).toBe("off");
  });
});

describe("focusedCacheHud", () => {
  const providerThreadId = ProviderThreadId.make("pi-child");
  const otherProviderThreadId = ProviderThreadId.make("old-provider");
  const selection = { instanceId: ProviderInstanceId.make("pi"), model: "saia/glm-5.3-flash" };
  const report = (usedTokens: number, timestamp: string) => ({
    usedTokens,
    maxTokens: 1_048_576,
    inputTokens: usedTokens - 298,
    cachedInputTokens: 0,
    outputTokens: 298,
    updatedAt: timestamp,
  });
  const stale = deriveCacheHud(
    ProviderDriverKind.make("pi"),
    [report(52_958, updatedAt)],
    selection,
  )!;
  const liveReport = report(210_460, "2026-10-13T11:15:52.165Z");
  const projection = {
    thread: { activeProviderThreadId: providerThreadId, modelSelection: selection },
    providerThreads: [{ id: providerThreadId, driver: ProviderDriverKind.make("pi") }],
    providerTurns: [{ providerThreadId, tokenUsage: liveReport }],
    visibleTurnItems: [],
  };

  it("refreshes a focused subagent from 53k to 210k without a shell update", () => {
    expect(presentCacheHud(stale, start).contextText).toBe("53k/1m");
    const result = focusedCacheHud(stale, projection)!;
    expect(result.usage).toEqual(liveReport);
    expect(presentCacheHud(result, start).contextText).toBe("210k/1m");
    expect(stale.usage.usedTokens).toBe(52_958);
  });

  it("uses only the active provider thread, regardless of report order", () => {
    const result = focusedCacheHud(stale, {
      ...projection,
      providerThreads: [
        ...projection.providerThreads,
        { id: otherProviderThreadId, driver: ProviderDriverKind.make("codex") },
      ],
      providerTurns: [
        ...projection.providerTurns,
        {
          providerThreadId: otherProviderThreadId,
          tokenUsage: report(900_000, "2026-10-13T12:00:00Z"),
        },
      ],
    });
    expect(result?.usage).toEqual(liveReport);
  });

  it("keeps the shell fallback while detail loads, including an empty shell", () => {
    expect(focusedCacheHud(stale, null)).toBe(stale);
    expect(focusedCacheHud(undefined, undefined)).toBeNull();
  });

  it("clears stale usage when the active provider has no applicable reports", () => {
    expect(focusedCacheHud(stale, { ...projection, providerTurns: [] })).toBeNull();
    expect(focusedCacheHud(stale, { ...projection, providerThreads: [] })).toBeNull();
    expect(
      focusedCacheHud(stale, {
        ...projection,
        thread: {
          ...projection.thread,
          modelSelection: { ...selection, model: "different-model" },
        },
        providerTurns: [
          {
            providerThreadId,
            tokenUsage: { ...liveReport, cacheScopeKey: "pi:saia/glm-5.3-flash" },
          },
        ],
      }),
    ).toBeNull();
  });

  it("shows context-only usage when the active provider reports no turn usage", () => {
    const acpProjection = {
      thread: { activeProviderThreadId: providerThreadId, modelSelection: selection },
      providerThreads: [
        {
          id: providerThreadId,
          driver: ProviderDriverKind.make("antigravity"),
          contextUsage: { usedTokens: 125_000, maxTokens: 1_048_576 },
          updatedAt: DateTime.makeUnsafe("2026-10-13T11:20:00.000Z"),
        },
      ],
      providerTurns: [],
      visibleTurnItems: [],
    };
    const result = focusedCacheHud(null, acpProjection)!;
    expect(result).toEqual({
      driver: ProviderDriverKind.make("antigravity"),
      usage: { usedTokens: 125_000, maxTokens: 1_048_576, updatedAt: "2026-10-13T11:20:00.000Z" },
      basis: "unknown",
    });
    expect(presentCacheHud(result, start).contextText).toBe("125k/1m");
  });

  it("does not carry a shell HUD's cache counts onto another provider", () => {
    const antigravityShell = hud({
      driver: ProviderDriverKind.make("antigravity"),
      basis: "unknown",
      usage: { updatedAt, usedTokens: 170_000, inputTokens: 170_000, cachedInputTokens: 167_000 },
    });
    const result = focusedCacheHud(antigravityShell, {
      thread: { activeProviderThreadId: providerThreadId, modelSelection: selection },
      providerThreads: [
        {
          id: providerThreadId,
          driver: ProviderDriverKind.make("codex"),
          contextUsage: { usedTokens: 50_000 },
          updatedAt: DateTime.makeUnsafe(updatedAt),
        },
      ],
      providerTurns: [],
      visibleTurnItems: [],
    });
    expect(result?.usage).toEqual({ usedTokens: 50_000, updatedAt });
  });

  it("marks usage before a completed compaction and keeps usage after one", () => {
    // liveReport is at 11:15:52.165Z; a newer compaction outdates it, an older one keeps it.
    const afterLiveCompaction = DateTime.makeUnsafe("2026-10-13T11:20:00.000Z");
    const beforeLiveCompaction = DateTime.makeUnsafe("2026-10-13T11:10:00.000Z");
    const outdated = focusedCacheHud(stale, {
      ...projection,
      visibleTurnItems: [
        {
          item: {
            type: "compaction",
            status: "completed",
            providerThreadId,
            completedAt: afterLiveCompaction,
            updatedAt: afterLiveCompaction,
          },
        },
      ],
    });
    expect(outdated?.compactedAt).toBe("2026-10-13T11:20:00.000Z");
    expect(outdated?.usage.cachedInputTokens).toBeUndefined();

    const kept = focusedCacheHud(stale, {
      ...projection,
      visibleTurnItems: [
        {
          item: {
            type: "compaction",
            status: "completed",
            providerThreadId,
            completedAt: beforeLiveCompaction,
            updatedAt: beforeLiveCompaction,
          },
        },
      ],
    });
    expect(kept?.usage).toEqual(liveReport);
    expect(kept?.compactedAt).toBeUndefined();

    // A retired provider thread's compaction does not clear the active provider thread's HUD.
    const retiredCompaction = focusedCacheHud(stale, {
      ...projection,
      visibleTurnItems: [
        {
          item: {
            type: "compaction",
            status: "completed",
            providerThreadId: otherProviderThreadId,
            completedAt: afterLiveCompaction,
            updatedAt: afterLiveCompaction,
          },
        },
      ],
    });
    expect(retiredCompaction?.usage).toEqual(liveReport);

    // The full-history fallback also skips rows from rolled-back runs.
    expect(
      latestCompletedCompactionAt(
        {
          runs: [{ id: "run:rolled-back", status: "rolled_back" }],
          turnItems: [
            {
              type: "compaction",
              status: "completed",
              runId: "run:rolled-back",
              providerThreadId,
              completedAt: afterLiveCompaction,
              updatedAt: afterLiveCompaction,
            },
          ],
        },
        providerThreadId,
      ),
    ).toBeNull();
  });
});

it("does not expose stale quota windows before usage access is granted", () => {
  const limits = {
    checkedAt: updatedAt,
    windows: [{ id: "weekly", kind: "weekly", label: "Weekly", usedPercent: 50 }],
  } as const;
  expect(cacheHudUsageWindows({ ...limits, needsUsageAccess: true })).toBeUndefined();
  expect(cacheHudUsageWindows(limits)).toBe(limits.windows);
  expect(cacheHudUsageWindows(undefined)).toBeUndefined();
});

describe("selected-model quota", () => {
  const windows = [
    { id: "3p-5h", kind: "session", label: "Claude and GPT models · 5-hour", usedPercent: 0 },
    { id: "gemini-5h", kind: "session", label: "Gemini Models · 5-hour", usedPercent: 11 },
    { id: "3p-weekly", kind: "weekly", label: "Claude and GPT models · Weekly", usedPercent: 0 },
    { id: "gemini-weekly", kind: "weekly", label: "Gemini Models · Weekly", usedPercent: 7 },
  ] as const;
  const provider = {
    driver: ProviderDriverKind.make("antigravity"),
    usageLimits: { checkedAt: updatedAt, windows },
  };

  it.each([
    ["gemini-4-neon", "Gemini", [windows[1], windows[3]]],
    ["claude-opus-5-5", "Claude / GPT", [windows[0], windows[2]]],
    ["gpt-6-luna", "Claude / GPT", [windows[0], windows[2]]],
  ] as const)("shows only the applicable windows for %s", (model, poolLabel, expected) => {
    expect(cacheHudQuotaForModel(provider, model)).toEqual({ poolLabel, windows: expected });
  });

  it("uses only the reported windows and does not substitute a different pool", () => {
    const partial = { ...provider, usageLimits: { checkedAt: updatedAt, windows: [windows[1]] } };
    expect(cacheHudQuotaForModel(partial, "gemini-4-neon")?.windows).toEqual([windows[1]]);
    expect(cacheHudQuotaForModel(partial, "gpt-6-luna")?.windows).toEqual([]);
  });

  it("hides inline Antigravity quota without a known model or usage access", () => {
    expect(cacheHudQuotaForModel(provider, null)).toBeUndefined();
    expect(cacheHudQuotaForModel(provider, "auto")).toBeUndefined();
    expect(
      cacheHudQuotaForModel(
        { ...provider, usageLimits: { ...provider.usageLimits, needsUsageAccess: true } },
        "gemini-4-neon",
      ),
    ).toBeUndefined();
  });

  it("keeps other providers' current quota windows", () => {
    const other = { ...provider, driver: ProviderDriverKind.make("codex") };
    expect(cacheHudQuotaForModel(other, "gpt-6-luna")?.windows).toBe(windows);
  });
});
