import { expect, it } from "vite-plus/test";
import { collectStableLimitPools } from "@t3tools/shared/forkStableAccountOrder";
import { ProviderDriverKind } from "@t3tools/contracts/providerInstance";
import { collectLimitPools, type LimitAccount } from "@t3tools/shared/usageLimits";
import {
  accountBarGridColumns,
  accountColors,
  accountInitials,
  accountSegments,
  accountSplitDetail,
  earlierResetSegment,
  formatResetWeekdayTime,
  lowestSegment,
  soonestResetIndex,
} from "./accountSplit.logic";

const NOW = Date.parse("2026-12-04T16:10:00Z");

function account(
  name: string,
  windows: LimitAccount["limits"]["windows"],
  extra: Partial<LimitAccount> = {},
): LimitAccount {
  return {
    key: `antigravity:${name}`,
    driver: ProviderDriverKind.make("antigravity"),
    displayName: name,
    email: undefined,
    plan: undefined,
    accentColor: undefined,
    environments: [],
    sourceLabel: null,
    redeem: null,
    limits: { checkedAt: "2026-12-04T16:08:00Z", windows },
    ...extra,
  };
}

const weekly = (usedPercent: number, resetsAt?: string) => ({
  id: "gemini-weekly",
  kind: "weekly" as const,
  label: "Gemini · Weekly",
  usedPercent,
  ...(resetsAt ? { resetsAt } : {}),
});

function weeklyPool(accounts: readonly LimitAccount[]) {
  const [pool] = collectLimitPools(accounts, NOW);
  const window = pool?.windows.find(({ id }) => id === "gemini-weekly");
  if (!window) throw new Error("missing pooled weekly window");
  return window;
}

it("keeps each account's own quota and reset, soonest reset first", () => {
  const window = weeklyPool([
    account("Personal", [weekly(88, "2026-12-08T07:10:00Z")]),
    account("Lab", [weekly(16, "2026-12-10T17:10:00Z")]),
  ]);
  expect(window.remainingPercent).toBe(48);
  expect(
    accountSegments(window, NOW).map(({ account, remaining, resetAt }) => [
      account.displayName,
      remaining,
      resetAt,
    ]),
  ).toEqual([
    ["Personal", 12, Date.parse("2026-12-08T07:10:00Z")],
    ["Lab", 84, Date.parse("2026-12-10T17:10:00Z")],
  ]);
});

it("keeps a column for an account that does not report the window", () => {
  const window = weeklyPool([
    account("Personal", [weekly(88)]),
    account("Lab", [{ id: "other", kind: "session", label: "Other", usedPercent: 0 }]),
  ]);
  expect(accountSegments(window, NOW).map(({ remaining }) => remaining)).toEqual([null, 12]);
});

it("drops reset times that have already passed", () => {
  const window = weeklyPool([
    account("Personal", [weekly(50, "2026-12-04T16:00:00Z")]),
    account("Lab", [weekly(50, "2026-12-05T16:00:00Z")]),
  ]);
  expect(accountSegments(window, NOW).map(({ resetAt }) => resetAt)).toEqual([
    null,
    Date.parse("2026-12-05T16:00:00Z"),
  ]);
});

const segments = (...remaining: Array<number | null>) =>
  remaining.map((value, index) => ({
    account: account(`A${index}`, []),
    remaining: value,
    timeLeft: null,
    resetAt: null,
    weight: 1,
  }));

it.each([
  { remaining: [50], expected: "none" },
  { remaining: [50, 50], expected: "full" },
  { remaining: [50, 61], expected: "full" },
  { remaining: [12, null], expected: "full" },
  { remaining: [null, null], expected: "none" },
  { remaining: [12, 84, 0], expected: "full" },
  { remaining: [12, 84, 0, 55], expected: "lowest" },
] as const)("labels $remaining as $expected", ({ remaining, expected }) => {
  expect(accountSplitDetail(segments(...remaining))).toBe(expected);
});

it("carries plan weights into segments and scales bar grid tracks proportionally", () => {
  const weighted = weeklyPool([
    account("A1", [weekly(20, "2026-12-08T07:10:00Z")], { quotaPlan: { preset: "ai-pro" } }),
    account("A2", [weekly(80, "2026-12-09T07:10:00Z")], { quotaPlan: { preset: "free" } }),
  ]);
  const weightedSegments = accountSegments(weighted, NOW);
  expect(weightedSegments.map(({ weight }) => weight)).toEqual([5, 1]);
  expect(accountBarGridColumns(weightedSegments)).toBe("minmax(14px, 5fr) minmax(14px, 1fr)");
  expect(accountBarGridColumns([{ weight: 20 }, { weight: 1 }])).toBe(
    "minmax(14px, 20fr) minmax(14px, 1fr)",
  );
  const equal = weeklyPool([
    account("A1", [weekly(20, "2026-12-08T07:10:00Z")]),
    account("A2", [weekly(80, "2026-12-09T07:10:00Z")]),
  ]);
  const equalSegments = accountSegments(equal, NOW);
  expect(equalSegments.map(({ weight }) => weight)).toEqual([1, 1]);
  expect(accountBarGridColumns(equalSegments)).toBe("minmax(14px, 1fr) minmax(14px, 1fr)");
});

function codex(
  name: string,
  windows: LimitAccount["limits"]["windows"],
  plan?: string,
): LimitAccount {
  return account(name, windows, {
    key: `codex:${name}`,
    driver: ProviderDriverKind.make("codex"),
    plan,
  });
}

function codexWeekly(accounts: readonly LimitAccount[]) {
  const [pool] = collectLimitPools(accounts, NOW);
  const window = pool?.windows.find(({ kind }) => kind === "weekly");
  if (!window) throw new Error("missing pooled codex weekly window");
  return window;
}

const weightMap = (window: ReturnType<typeof codexWeekly>) =>
  Object.fromEntries(
    accountSegments(window, NOW).map(({ account, weight }) => [account.displayName, weight]),
  );

it("keeps contributing weights when a missing or expired account has an unknown plan", () => {
  const missing = codexWeekly([
    codex("Pro 200", [weekly(10, "2026-12-08T07:10:00Z")], "ChatGPT Pro 200 Subscription"),
    codex("Plus", [weekly(90, "2026-12-08T07:10:00Z")], "ChatGPT Plus Subscription"),
    codex("Unknown", [{ id: "primary", kind: "session", label: "5h", usedPercent: 20 }]),
  ]);
  expect(missing.remainingPercent).toBe(86);
  expect(weightMap(missing)).toEqual({ "Pro 200": 20, Plus: 1, Unknown: 1 });

  const expired = codexWeekly([
    codex("Pro 200", [weekly(10, "2026-12-08T07:10:00Z")], "ChatGPT Pro 200 Subscription"),
    codex("Plus", [weekly(90, "2026-12-08T07:10:00Z")], "ChatGPT Plus Subscription"),
    codex("Unknown", [weekly(50, "2026-12-04T15:00:00Z")]),
  ]);
  expect(expired.remainingPercent).toBe(86);
  expect(weightMap(expired)).toEqual({ "Pro 200": 20, Plus: 1, Unknown: 1 });

  const unweighted = codexWeekly([
    codex("Pro 200", [weekly(10, "2026-12-08T07:10:00Z")], "ChatGPT Pro 200 Subscription"),
    codex("Unknown", [weekly(50, "2026-12-08T07:10:00Z")]),
    codex(
      "Plus",
      [{ id: "primary", kind: "session", label: "5h", usedPercent: 20 }],
      "ChatGPT Plus Subscription",
    ),
  ]);
  expect(weightMap(unweighted)).toEqual({ "Pro 200": 1, Unknown: 1, Plus: 1 });

  const single = weeklyPool([
    account("A1", [weekly(20, "2026-12-08T07:10:00Z")], { quotaPlan: { preset: "ai-pro" } }),
    account("A2", [{ id: "gemini-5h", kind: "session", label: "Session", usedPercent: 0 }], {
      quotaPlan: { preset: "free" },
    }),
  ]);
  expect(
    Object.fromEntries(
      accountSegments(single, NOW).map(({ account, weight }) => [account.displayName, weight]),
    ),
  ).toEqual({ A1: 5, A2: 1 });
});

it("finds the account with the least quota left", () => {
  expect(lowestSegment(segments(55, null, 3, 40))?.remaining).toBe(3);
  expect(lowestSegment(segments(null))).toBeNull();
});

it("shows the soonest refill among tied lowest accounts without reordering columns", () => {
  const [pool] = collectStableLimitPools(
    [
      account("A", [weekly(100, "2026-12-04T21:00:00Z")]),
      account("B", [weekly(100, "2026-12-04T16:20:00Z")]),
      account("C", [weekly(100)]),
      account("D", [weekly(50, "2026-12-04T16:15:00Z")]),
    ],
    NOW,
  );
  const window = pool?.windows[0];
  if (!window) throw new Error("missing pooled weekly window");
  const split = accountSegments(window, NOW);
  expect(split.map(({ account }) => account.displayName)).toEqual(["A", "B", "C", "D"]);
  expect(accountSplitDetail(split)).toBe("lowest");
  expect(lowestSegment(split)?.account.displayName).toBe("B");
});

it("always includes the short weekday and clock time for resets", () => {
  const options = { hour12: false, locale: "en-GB", timeZone: "UTC" };
  expect(formatResetWeekdayTime(Date.parse("2026-12-04T20:42:00Z"), options)).toBe("Fri 20:42");
  expect(formatResetWeekdayTime(Date.parse("2026-12-08T07:10:00Z"), options)).toBe("Tue 07:10");
});

it("finds the account index with the soonest future reset", () => {
  const resets = [null, Date.parse("2026-12-09T07:10:00Z"), Date.parse("2026-12-08T07:10:00Z")];
  const withResets = segments(50, 50, 50).map((segment, index) => ({
    ...segment,
    resetAt: resets[index]!,
  }));
  expect(soonestResetIndex(withResets)).toBe(2);
  expect(soonestResetIndex(segments(50, 50))).toBe(-1);

  const tiedAt = Date.parse("2026-12-08T07:10:00Z");
  const tied = segments(80, 20, 10).map((segment, index) => ({
    ...segment,
    resetAt: index < 2 ? tiedAt : Date.parse("2026-12-09T07:10:00Z"),
  }));
  expect(soonestResetIndex(tied)).toBe(1);
});

it("returns an earlier-resetting account only when it resets sooner than the lowest one", () => {
  const t1 = Date.parse("2026-12-05T07:10:00Z");
  const t2 = Date.parse("2026-12-09T07:10:00Z");
  const same = segments(90, 80, 3, 60).map((segment) => ({ ...segment, resetAt: t1 }));
  expect(earlierResetSegment(same, lowestSegment(same))).toBeNull();

  const lowestFirst = segments(90, 80, 3, 60).map((segment, index) => ({
    ...segment,
    resetAt: index === 2 ? t1 : t2,
  }));
  expect(earlierResetSegment(lowestFirst, lowestSegment(lowestFirst))).toBeNull();

  const alphaFirst = segments(90, 80, 3, 60).map((segment, index) => ({
    ...segment,
    resetAt: index === 0 ? t1 : t2,
  }));
  expect(earlierResetSegment(alphaFirst, lowestSegment(alphaFirst))).toBe(alphaFirst[0]);

  const lowestMissingReset = segments(90, 80, 3, 60).map((segment, index) => ({
    ...segment,
    resetAt: index === 0 ? t1 : index === 2 ? null : t2,
  }));
  expect(earlierResetSegment(lowestMissingReset, lowestSegment(lowestMissingReset))).toBe(
    lowestMissingReset[0],
  );
});

it("names accounts by display name, then email, then position", () => {
  expect(accountInitials(account("Lab Account", []), 0)).toBe("LA");
  expect(
    accountInitials(account("x", [], { displayName: null, email: "lina@example.org" }), 0),
  ).toBe("LE");
  expect(accountInitials(account("x", [], { displayName: null }), 2)).toBe("3");
});

it("uses an account's provider accent colour and otherwise a fixed neutral fallback", () => {
  expect(accountColors(account("Lab", [], { accentColor: "#ffcc00" }))).toEqual({
    fill: "#ffcc00",
    chip: "#ffcc00",
    chipForeground: "#000000",
  });
  const first = accountColors(account("Lab", []));
  const second = accountColors(account("Personal", [], { key: "other-env:antigravity-2" }));
  expect(first).toEqual({
    fill: "var(--muted-foreground)",
    chip: "var(--muted)",
    chipForeground: "var(--muted-foreground)",
  });
  expect(second).toEqual(first);
});
