import { describe, expect, it } from "vite-plus/test";
import { ProviderDriverKind } from "@t3tools/contracts/providerInstance";
import type { LimitAccount } from "./usageLimits.ts";
import { collectLimitPools } from "./usageLimits.ts";
import { blockingQuotaWindow, blockingHttpQuotaWindow } from "./forkQuotaAvailability.ts";

const now = Date.parse("2026-12-28T17:04:00Z");
const checkedAt = "2026-12-28T17:02:00Z";
const weeklyReset = "2027-01-03T13:12:00Z";
const sessionReset = "2026-12-28T22:01:00Z";
const short = (id: string, usedPercent = 1) => ({
  id,
  kind: "session" as const,
  label: "Session",
  usedPercent,
  resetsAt: sessionReset,
});
const long = (id: string, usedPercent = 100) => ({
  id,
  kind: "weekly" as const,
  label: "Weekly",
  usedPercent,
  resetsAt: weeklyReset,
});
const snapshot = (windows: LimitAccount["limits"]["windows"]) => ({ checkedAt, windows });
describe("effective short-window quota", () => {
  it.each([
    ["antigravity", "gemini-5h", "gemini-weekly"],
    ["antigravity", "3p-5h", "3p-weekly"],
    ["claudeAgent", "five_hour", "seven_day"],
    ["codex", "primary", "secondary"],
    ["codex", "secondary", "primary"],
    ["opencode", "go_rolling", "go_weekly"],
  ] as const)("blocks known %s %s only on its exact longer window", (driver, id, gate) => {
    const reported = short(id);
    const blocker = long(gate);
    expect(blockingQuotaWindow(driver, snapshot([reported, blocker]), reported, now)).toBe(blocker);
    expect(
      blockingQuotaWindow(driver, snapshot([reported, long(gate, 99)]), reported, now),
    ).toBeUndefined();
    expect(
      blockingQuotaWindow(
        driver,
        snapshot([reported, { ...blocker, overageAllowed: true }]),
        reported,
        now,
      ),
    ).toBeUndefined();
    expect(
      blockingQuotaWindow(
        driver,
        snapshot([reported, { ...blocker, resetsAt: checkedAt }]),
        reported,
        now,
      ),
    ).toBeUndefined();
    expect(
      blockingQuotaWindow(
        driver,
        snapshot([reported, { ...blocker, resetsAt: undefined }]),
        reported,
        now,
      ),
    ).toBeUndefined();
    expect(
      blockingQuotaWindow(
        driver,
        snapshot([reported, { ...blocker, modelIds: ["different"] }]),
        reported,
        now,
      ),
    ).toBeUndefined();
    expect(
      blockingQuotaWindow(
        driver,
        { ...snapshot([reported, blocker]), unavailable: { reason: "probeFailed" } },
        reported,
        now,
      ),
    ).toBeUndefined();
  });

  it("accepts a current minute reading but never an already-expired gate", () => {
    const reported = short("gemini-5h");
    const blocker = long("gemini-weekly");
    const withinMinute = "2026-12-28T17:04:30Z";
    expect(
      blockingQuotaWindow(
        "antigravity",
        { checkedAt: withinMinute, windows: [reported, blocker] },
        reported,
        now,
      ),
    ).toBe(blocker);
    expect(
      blockingQuotaWindow(
        "antigravity",
        {
          checkedAt: withinMinute,
          windows: [reported, { ...blocker, resetsAt: "2026-12-28T17:04:20Z" }],
        },
        reported,
        now,
      ),
    ).toBeUndefined();
    expect(
      blockingQuotaWindow(
        "antigravity",
        { checkedAt: "2026-12-28T17:05:01Z", windows: [reported, blocker] },
        reported,
        now,
      ),
    ).toBeUndefined();
  });

  it("uses the original plan weights, never the active-only denominator or other family", () => {
    const account = (
      key: string,
      quotaPlan: LimitAccount["quotaPlan"],
      windows: LimitAccount["limits"]["windows"],
    ): LimitAccount => ({
      key,
      driver: ProviderDriverKind.make("antigravity"),
      quotaPlan,
      displayName: key,
      email: undefined,
      plan: undefined,
      accentColor: undefined,
      environments: [],
      sourceLabel: null,
      redeem: null,
      limits: snapshot(windows),
    });
    const accounts = [
      account("A1", { preset: "ai-ultra" }, [
        short("gemini-5h", 1),
        long("gemini-weekly", 59),
        short("3p-5h", 7),
        long("3p-weekly", 34),
      ]),
      account("A2", { preset: "ai-pro" }, [
        { ...short("gemini-5h", 0), resetsAt: undefined },
        long("gemini-weekly"),
        { ...short("3p-5h", 0), resetsAt: undefined },
        long("3p-weekly"),
      ]),
    ];
    const original = structuredClone(accounts);
    const [pool] = collectLimitPools(accounts, now);
    const gemini = pool!.windows.find(({ id }) => id === "gemini-5h")!;
    const proxy = pool!.windows.find(({ id }) => id === "3p-5h")!;
    expect(gemini.remainingPercent).toBe(79);
    expect(proxy.remainingPercent).toBe(74);
    expect(gemini.reportedUsedPercent).toBe(1);
    expect(gemini.members.find((member) => member.account.key === "A2")).toMatchObject({
      reported: { usedPercent: 0 },
      window: { usedPercent: 100, resetsAt: weeklyReset },
      blockedBy: { id: "gemini-weekly" },
    });
    const separate = short("3p-5h");
    expect(
      blockingQuotaWindow(
        "antigravity",
        snapshot([separate, long("gemini-weekly")]),
        separate,
        now,
      ),
    ).toBeUndefined();
    expect(accounts).toEqual(original);
  });

  it("keeps unknown family ids and stale reported sessions unblocked", () => {
    const unknown = short("unknown-5h");
    expect(
      blockingQuotaWindow("antigravity", snapshot([unknown, long("unknown-weekly")]), unknown, now),
    ).toBeUndefined();
    const expired = { ...short("gemini-5h"), resetsAt: checkedAt };
    expect(
      blockingQuotaWindow("antigravity", snapshot([expired, long("gemini-weekly")]), expired, now),
    ).toBeUndefined();
  });

  it("locks HTTP hour only with its own unambiguous future daily gate", () => {
    const hour = { id: "hour", kind: "other" as const, label: "Hour", usedPercent: 0 };
    const day = { ...long("day"), kind: "other" as const, label: "Day" };
    const account = { id: "saia", label: "SAIA", windows: [hour, day] };
    const source = { checkedAt };
    expect(blockingHttpQuotaWindow(source, account, hour, now)).toBe(day);
    expect(
      blockingHttpQuotaWindow({ ...source, error: "failed" }, account, hour, now),
    ).toBeUndefined();
    expect(
      blockingHttpQuotaWindow(
        source,
        { ...account, windows: [hour, day, { ...day, id: "daily" }] },
        hour,
        now,
      ),
    ).toBeUndefined();
    expect(
      blockingHttpQuotaWindow(
        source,
        { ...account, windows: [hour, { ...day, resetsAt: checkedAt }] },
        hour,
        now,
      ),
    ).toBeUndefined();
    expect(
      blockingHttpQuotaWindow(source, { ...account, windows: [hour] }, hour, now),
    ).toBeUndefined();
  });
});

describe("desktop dependent-window presentation", () => {
  const options = { honorLongGateAfterShortExpiry: true } as const;
  it("preserves conservative default while recognizing a current hard gate on an expired short reading", () => {
    const expired = { ...short("gemini-5h", 0), resetsAt: checkedAt };
    const blocker = long("gemini-weekly");
    const read = snapshot([expired, blocker]);
    expect(blockingQuotaWindow("antigravity", read, expired, now)).toBeUndefined();
    expect(blockingQuotaWindow("antigravity", read, expired, now, options)).toBe(blocker);
    for (const other of [
      long("gemini-weekly", 99.6),
      { ...blocker, resetsAt: checkedAt },
      { ...blocker, resetsAt: undefined },
      { ...blocker, overageAllowed: true },
      { ...blocker, modelIds: ["other"] },
      { ...blocker, providerIds: ["other"] },
    ]) {
      expect(
        blockingQuotaWindow("antigravity", snapshot([expired, other]), expired, now, options),
      ).toBeUndefined();
    }
    expect(
      blockingQuotaWindow(
        "antigravity",
        snapshot([expired, blocker, blocker]),
        expired,
        now,
        options,
      ),
    ).toBeUndefined();
    const invalid = { ...expired, resetsAt: "invalid" };
    expect(
      blockingQuotaWindow("antigravity", snapshot([invalid, blocker]), invalid, now, options),
    ).toBeUndefined();
    const separate = { ...expired, id: "3p-5h" };
    expect(
      blockingQuotaWindow("antigravity", snapshot([separate, blocker]), separate, now, options),
    ).toBeUndefined();
  });

  it("distinguishes rounded weekly zero from exact exhaustion and keeps the original weights", () => {
    const accounts = (weeklyUsed: number, expired: boolean): LimitAccount[] =>
      ["A1", "A2"].map((key, index) => ({
        key,
        driver: ProviderDriverKind.make("antigravity"),
        quotaPlan: { preset: index === 0 ? "ai-ultra" : "ai-pro" },
        displayName: key,
        email: undefined,
        plan: undefined,
        accentColor: undefined,
        environments: [],
        sourceLabel: null,
        redeem: null,
        limits: snapshot([
          { ...short("gemini-5h", 0), resetsAt: index === 0 && expired ? checkedAt : undefined },
          long("gemini-weekly", index === 0 ? weeklyUsed : 100),
          { ...short("3p-5h", 0), resetsAt: undefined },
          long("3p-weekly", 40),
        ]),
      }));
    const fractional = collectLimitPools(accounts(99.6, false), now, options)[0]!;
    expect(fractional.windows.find((w) => w.id === "gemini-5h")?.remainingPercent).toBe(80);
    expect(fractional.windows.find((w) => w.id === "gemini-weekly")).toMatchObject({
      remainingPercent: 0,
      positiveRemainder: true,
    });
    const blockedAccounts = accounts(100, true);
    const original = structuredClone(blockedAccounts);
    const pool = collectLimitPools(blockedAccounts, now, options)[0]!;
    const session = pool.windows.find((w) => w.id === "gemini-5h")!;
    expect(session).toMatchObject({ remainingPercent: 0, reportedUsedPercent: 0, pace: null });
    expect(session.positiveRemainder).toBeUndefined();
    expect(session.currentMembers).toHaveLength(2);
    expect(session.members.every((member) => member.blockedBy !== undefined)).toBe(true);
    expect(session.members.find((member) => member.account.key === "A1")).toMatchObject({
      shortReadingExpired: true,
      reported: { usedPercent: 0 },
      window: { usedPercent: 100 },
      refillPercent: 0,
    });
    expect(pool.windows.find((w) => w.id === "3p-5h")?.remainingPercent).toBe(100);
    expect(pool.windows.find((w) => w.id === "3p-weekly")?.remainingPercent).toBe(60);
    expect(blockedAccounts).toEqual(original);
    const currentRawUsed = blockedAccounts.map((account) =>
      account.key === "A2"
        ? {
            ...account,
            limits: {
              ...account.limits,
              windows: account.limits.windows.map((w) =>
                w.id === "gemini-5h" ? { ...w, usedPercent: 80, resetsAt: sessionReset } : w,
              ),
            },
          }
        : account,
    );
    expect(
      collectLimitPools(currentRawUsed, now, options)[0]?.windows.find((w) => w.id === "gemini-5h"),
    ).toMatchObject({ remainingPercent: 0, reportedUsedPercent: 80 });

    const afterReset = Date.parse(weeklyReset);
    const released = collectLimitPools(blockedAccounts, afterReset, options)[0]!;
    expect(
      released.windows
        .find((w) => w.id === "gemini-5h")
        ?.members.every((member) => member.blockedBy === undefined),
    ).toBe(true);
  });

  it("recognizes a known daily gate even after the displayed hour expired, without blocking a near-zero day", () => {
    const hour = {
      id: "hour",
      kind: "other" as const,
      label: "Hour",
      usedPercent: 0,
      resetsAt: checkedAt,
    };
    const day = { ...long("day"), kind: "other" as const, label: "Day" };
    const account = { id: "saia", label: "SAIA", windows: [hour, day] };
    expect(blockingHttpQuotaWindow({ checkedAt }, account, hour, now)).toBeUndefined();
    expect(blockingHttpQuotaWindow({ checkedAt }, account, hour, now, options)).toBe(day);
    expect(
      blockingHttpQuotaWindow(
        { checkedAt },
        { ...account, windows: [hour, { ...day, usedPercent: 99.6 }] },
        hour,
        now,
        options,
      ),
    ).toBeUndefined();
  });
});
