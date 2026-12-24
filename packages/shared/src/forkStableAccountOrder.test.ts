import { ProviderDriverKind } from "@t3tools/contracts/providerInstance";
import type { ServerProviderUsageWindow } from "@t3tools/contracts/providerUsageLimits";
import { describe, expect, it } from "vite-plus/test";

import { collectStableLimitPools } from "./forkStableAccountOrder.ts";
import { collectLimitPools, type LimitAccount } from "./usageLimits.ts";

const NOW = Date.parse("2026-12-07T19:00:00.000Z");
const at = (time: string) => `2026-12-07T${time}:00.000Z`;

const session = (id: string, usedPercent: number, resetsAt: string): ServerProviderUsageWindow => ({
  id,
  kind: "session",
  label: "5-hour",
  usedPercent,
  windowDurationMins: 300,
  resetsAt,
});
const weekly = (id: string, usedPercent: number, resetsAt: string): ServerProviderUsageWindow => ({
  id,
  kind: "weekly",
  label: "Weekly",
  usedPercent,
  windowDurationMins: 7 * 24 * 60,
  resetsAt,
});

function account(
  driver: string,
  key: string,
  displayName: string | null,
  windows: readonly ServerProviderUsageWindow[],
): LimitAccount {
  return {
    key,
    driver: ProviderDriverKind.make(driver),
    displayName,
    email: displayName ? undefined : `${key}@example.com`,
    plan: undefined,
    accentColor: undefined,
    environments: [],
    sourceLabel: null,
    redeem: null,
    limits: { checkedAt: at("18:55"), windows },
  };
}

const names = (pool: ReturnType<typeof collectStableLimitPools>[number] | undefined) =>
  pool?.windows.map((window) =>
    window.columns.map((column) => (column.window ? column.account.key : null)),
  );

describe("stable pooled account order", () => {
  it.each(["antigravity", "claudeAgent", "codex"] as const)(
    "keeps %s accounts in place when the soonest reset moves to another account",
    (driver) => {
      const [sessionId, weeklyId] = (
        {
          antigravity: ["gemini-5h", "gemini-weekly"],
          claudeAgent: ["five_hour", "seven_day"],
          codex: ["primary", "secondary"],
        } as const
      )[driver];
      const snapshot = (a1Reset: string, a2Reset: string) => [
        account(driver, "a2", "A2", [
          session(sessionId, 0, at(a2Reset)),
          weekly(weeklyId, 98, "2026-12-12T22:49:00.000Z"),
        ]),
        account(driver, "a1", "A1", [
          session(sessionId, 35, at(a1Reset)),
          weekly(weeklyId, 13, "2026-12-13T13:12:00.000Z"),
        ]),
      ];
      // A1 refills first, then A2 does: upstream swaps the columns between the two readings.
      const before = snapshot("19:15", "23:57");
      const after = snapshot("23:59", "23:57");
      expect(collectLimitPools(before, NOW)[0]?.accounts.map((a) => a.key)).toEqual(["a1", "a2"]);
      expect(collectLimitPools(after, NOW)[0]?.accounts.map((a) => a.key)).toEqual(["a2", "a1"]);

      for (const accounts of [before, after, after.toReversed()]) {
        const [pool] = collectStableLimitPools(accounts, NOW);
        expect(pool?.accounts.map((a) => a.key)).toEqual(["a1", "a2"]);
        expect(names(pool)).toEqual([
          ["a1", "a2"],
          ["a1", "a2"],
        ]);
        expect(pool?.windows[0]?.members.map((member) => member.account.key)).toEqual(["a1", "a2"]);
      }
    },
  );

  it("keeps reset lists, totals and gaps unchanged", () => {
    const accounts = [
      account("claudeAgent", "b", "Work", [session("five_hour", 90, at("20:00"))]),
      account("claudeAgent", "a", "Personal 10", [weekly("seven_day", 40, at("21:00"))]),
      account("claudeAgent", "c", "Personal 2", [
        session("five_hour", 10, at("22:00")),
        weekly("seven_day", 60, at("23:00")),
      ]),
    ];
    const [upstream] = collectLimitPools(accounts, NOW);
    const [stable] = collectStableLimitPools(accounts, NOW);
    // Names compare numerically, so "Personal 2" comes before "Personal 10".
    expect(stable?.accounts.map((a) => a.key)).toEqual(["c", "a", "b"]);
    expect(names(stable)).toEqual([
      ["c", null, "b"],
      ["c", "a", null],
    ]);
    const totals = (pool: typeof stable) =>
      pool?.windows.map(({ id, remainingPercent, pace, resets }) => ({
        id,
        remainingPercent,
        pace,
        resets,
      }));
    expect(totals(stable)).toEqual(totals(upstream));
  });

  it("falls back to e-mail, then key when accounts have neither a name nor e-mail", () => {
    const accounts = [
      account("codex", "zed", null, [weekly("secondary", 10, at("20:00"))]),
      account("codex", "amy", null, [weekly("secondary", 10, at("23:00"))]),
      {
        ...account("codex", "bob", null, [weekly("secondary", 10, at("19:30"))]),
        email: undefined,
      },
    ];
    const [pool] = collectStableLimitPools(accounts, NOW);
    expect(pool?.accounts.map((a) => a.key)).toEqual(["amy", "bob", "zed"]);
  });

  it("uses raw keys when distinct account keys compare equal under collation", () => {
    const plain = "env:ab";
    const joined = "env:a\u200Db";
    const snapshot = (plainReset: string, joinedReset: string) => [
      account("codex", plain, "Codex", [weekly("secondary", 10, at(plainReset))]),
      account("codex", joined, "Codex", [weekly("secondary", 10, at(joinedReset))]),
    ];
    for (const accounts of [snapshot("21:00", "20:00"), snapshot("20:00", "21:00")]) {
      const [pool] = collectStableLimitPools(accounts, NOW);
      expect(pool?.accounts.map(({ key }) => key)).toEqual([plain, joined]);
      expect(names(pool)).toEqual([[plain, joined]]);
      expect(pool?.windows[0]?.members.map(({ account }) => account.key)).toEqual([plain, joined]);
    }
  });
});
