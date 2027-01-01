import { it, expect } from "vite-plus/test";
import * as SecureRandom from "effect/crypto/SecureRandom";
import { createForkTrafficHistory } from "./forkTrafficHistory";
import { dayStart, hourStart, HOUR, UNKNOWN } from "./forkTrafficHistoryModel";

it("persists local history across clients and corrects original hour and calendar day without double-counting", async () => {
  const name = `traffic-history-test-${SecureRandom.uuidV4Unsafe()}`;
  let now = new Date(2026, 11, 31, 23, 59, 59).getTime();
  const originalDay = dayStart(now);
  const originalHour = hourStart(now);
  const a = createForkTrafficHistory(
    () => indexedDB,
    () => now,
    name,
  );
  const b = createForkTrafficHistory(
    () => indexedDB,
    () => now,
    name,
  );
  try {
    const receipt = a.receive("machine-a", 100);
    expect(receipt).toBeDefined();
    b.sent("machine-a", 8);
    await Promise.all([a.flush(), b.flush()]);
    now += 2_000; // next local calendar day
    receipt?.(70, "backgroundOnly", { harness: "codex", project: "project-a" });
    b.http("machine-a", 20, "onDemand", { harness: "codex", project: "project-a" });
    await Promise.all([a.flush(), b.flush()]);
    await a.close();
    const restarted = createForkTrafficHistory(
      () => indexedDB,
      () => now,
      name,
    );
    try {
      const hourly = await restarted.read(1);
      const old = hourly.buckets.find((bucket) => bucket.start === originalHour);
      expect(old?.total.received).toBe(100n);
      expect(old?.total.sent).toBe(8n);
      expect(old?.total.backgroundOnly).toBe(70n);
      expect(old?.total.unclassified).toBe(30n);
      expect(old?.rows.find((row) => row.harness === UNKNOWN)?.counts.sent).toBe(8n);
      const daily = await restarted.read(7);
      expect(
        daily.buckets.find((bucket) => bucket.start === originalDay)?.total.backgroundOnly,
      ).toBe(70n);
      expect(daily.buckets.reduce((sum, bucket) => sum + bucket.total.received, 0n)).toBe(120n);
      expect(daily.buckets.reduce((sum, bucket) => sum + bucket.total.http, 0n)).toBe(20n);
      now += 91 * 24 * HOUR;
      expect((await restarted.read(90)).buckets).toEqual([]);
    } finally {
      await restarted.close();
    }
  } finally {
    await a.close();
    await b.close();
    indexedDB.deleteDatabase(name);
  }
});

it("never applies a late receipt correction to a recreated historical bucket after a clock jump", async () => {
  const name = `traffic-generation-test-${SecureRandom.uuidV4Unsafe()}`;
  let now = Date.UTC(2027, 0, 7, 12);
  const original = now;
  const history = createForkTrafficHistory(
    () => indexedDB,
    () => now,
    name,
  );
  try {
    const stale = history.receive("a", 100);
    await history.flush();
    now += 91 * 24 * HOUR;
    await history.read(90); // prune both original buckets
    now = original; // wall clock correction recreates the same keys
    history.receive("a", 100);
    await history.flush();
    stale?.(70, "backgroundOnly", { harness: "codex" });
    await history.flush();
    const result = await history.read(7);
    expect(result.buckets.reduce((sum, b) => sum + b.total.received, 0n)).toBe(100n);
    expect(result.buckets.reduce((sum, b) => sum + b.total.unclassified, 0n)).toBe(100n);
    expect(result.buckets.reduce((sum, b) => sum + b.total.backgroundOnly, 0n)).toBe(0n);
  } finally {
    await history.close();
    indexedDB.deleteDatabase(name);
  }
});

it("retains an explicit history loss warning across renderer restarts", async () => {
  const name = `traffic-incomplete-test-${SecureRandom.uuidV4Unsafe()}`;
  let blocked = true;
  const now = Date.UTC(2027, 0, 7, 12);
  const history = createForkTrafficHistory(
    () => {
      if (blocked) throw new Error("local store unavailable");
      return indexedDB;
    },
    () => now,
    name,
  );
  try {
    const lost = history.receive("a", 100);
    await expect(history.flush()).rejects.toThrow("local store unavailable");
    blocked = false;
    history.receive("a", 100);
    lost?.(50, "backgroundOnly", { harness: "codex" });
    await history.flush();
    const restarted = createForkTrafficHistory(
      () => indexedDB,
      () => now,
      name,
    );
    try {
      const result = await restarted.read(1);
      expect(result.incomplete).toBe(true);
      expect(result.buckets.reduce((sum, b) => sum + b.total.received, 0n)).toBe(100n);
      expect(result.buckets.reduce((sum, b) => sum + b.total.backgroundOnly, 0n)).toBe(0n);
    } finally {
      await restarted.close();
    }
  } finally {
    await history.close();
    indexedDB.deleteDatabase(name);
    localStorage.removeItem(name + ":incomplete-at");
  }
});

it("retains the recorded local day of an incomplete interval at the oldest displayed calendar day", async () => {
  const name = `traffic-local-day-test-${SecureRandom.uuidV4Unsafe()}`;
  const now = new Date(2027, 0, 7, 12).getTime();
  const oldest = dayStart(now) - 6 * 24 * HOUR;
  // Simulate a positive-offset desktop's 00:01 on the oldest day: the UTC instant
  // is yesterday but its recorded local-calendar day is included in this period.
  const key = name + ":incomplete-at";
  localStorage.setItem(key, JSON.stringify({ at: oldest - HOUR + 60_000, day: oldest }));
  const history = createForkTrafficHistory(
    () => indexedDB,
    () => now,
    name,
  );
  try {
    expect((await history.read(7)).incomplete).toBe(true);
    localStorage.removeItem(key);
    const restarted = createForkTrafficHistory(
      () => indexedDB,
      () => now,
      name,
    );
    try {
      expect((await restarted.read(7)).incomplete).toBe(true);
    } finally {
      await restarted.close();
    }
  } finally {
    await history.close();
    indexedDB.deleteDatabase(name);
    localStorage.removeItem(key);
  }
});

it("does not coalesce loss warnings across hourly bucket boundaries", async () => {
  const name = `traffic-hour-loss-test-${SecureRandom.uuidV4Unsafe()}`;
  let now = hourStart(Date.UTC(2027, 0, 7, 12)) + HOUR - 1_000;
  let blocked = true;
  const history = createForkTrafficHistory(
    () => {
      if (blocked) throw new Error("local store unavailable");
      return indexedDB;
    },
    () => now,
    name,
  );
  try {
    history.receive("a", 100);
    await expect(history.flush()).rejects.toThrow("local store unavailable");
    now += 2_000;
    history.receive("a", 100);
    await expect(history.flush()).rejects.toThrow("local store unavailable");
    blocked = false;
    now = hourStart(now) + 23 * HOUR;
    expect((await history.read(1)).incomplete).toBe(true);
  } finally {
    await history.close();
    indexedDB.deleteDatabase(name);
    localStorage.removeItem(name + ":incomplete-at");
  }
});
