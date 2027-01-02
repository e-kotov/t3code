import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { ProviderDriverKind } from "@t3tools/contracts/providerInstance";
import { expect, it } from "vite-plus/test";

import { createForkLimitReadings } from "./forkLimitReadings.ts";
import type { LimitAccount, LimitPresentations } from "./usageLimits.ts";

const laptop = EnvironmentId.make("laptop");
const desktop = EnvironmentId.make("desktop");
const presentations: LimitPresentations = new Map([
  [laptop, { entry: { target: { label: "Laptop" } }, serverConfig: null }],
  [desktop, { entry: { target: { label: "Desktop" } }, serverConfig: null }],
]);
const account = (
  key: string,
  usedPercent: number,
  checkedAt = "2026-09-03T11:00:00.000Z",
): LimitAccount => ({
  key,
  driver: ProviderDriverKind.make("codex"),
  displayName: key,
  email: undefined,
  plan: undefined,
  accentColor: undefined,
  environments: [],
  sourceLabel: null,
  redeem: null,
  limits: {
    checkedAt,
    windows: [{ id: "primary", kind: "session", label: "Session", usedPercent }],
  },
});

it("does not replace the account for a single presentation or single reporting machine", () => {
  const row = account("a", 40);
  for (const input of [new Map([[laptop, presentations.get(laptop)!]]), presentations]) {
    const readings = createForkLimitReadings(input);
    const accounts = new Map([[row.key, row]]);
    readings.record(row.key, row, laptop);
    readings.apply(accounts);
    expect(accounts.get(row.key)).toBe(row);
  }
});

it("keeps the first same-machine tie and replaces only with a strictly fresher reading", () => {
  const readings = createForkLimitReadings(presentations);
  const first = account("a", 40);
  const tied = account("a", 70);
  const newer = account("a", 55, "2026-09-03T12:00:00.000Z");
  const other = account("a", 20);
  readings.record("a", first, laptop);
  readings.record("a", tied, laptop);
  readings.record("a", other, desktop);
  const accounts = new Map([["a", first]]);
  readings.apply(accounts);
  expect(accounts.get("a")?.readings?.[0]?.windows).toBe(first.limits.windows);
  readings.record("a", newer, laptop);
  readings.record("a", tied, laptop);
  readings.apply(accounts);
  expect(accounts.get("a")?.readings?.[0]?.windows).toBe(newer.limits.windows);
  expect(accounts.get("a")?.readings?.[1]?.windows).toBe(other.limits.windows);
});

it("orders equal timestamps by the winning windows object and keeps separate accounts isolated", () => {
  const readings = createForkLimitReadings(presentations);
  const first = account("a", 40);
  const winner = account("a", 55);
  const unrelated = account("b", 90);
  readings.record("a", first, laptop);
  readings.record("b", unrelated, desktop);
  readings.record("a", winner, desktop);
  const accounts = new Map([
    ["a", winner],
    ["b", unrelated],
  ]);
  readings.apply(accounts);
  expect([...accounts.keys()]).toEqual(["a", "b"]);
  expect(accounts.get("a")?.readings?.map(({ environmentId }) => environmentId)).toEqual([
    desktop,
    laptop,
  ]);
  expect(accounts.get("a")?.readings?.[0]?.windows).toBe(winner.limits.windows);
  expect(accounts.get("b")).toBe(unrelated);
});
