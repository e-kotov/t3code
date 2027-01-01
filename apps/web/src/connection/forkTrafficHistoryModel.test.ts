import { describe, expect, it } from "vite-plus/test";
import {
  applyDelta,
  CATEGORIES,
  dayStart,
  emptyCounts,
  HOUR,
  hourStart,
  makeBucket,
  matchTrafficRow,
  OVERFLOW,
  parseBucket,
  UNKNOWN,
  type Delta,
} from "./forkTrafficHistoryModel";
const at = new Date(2026, 11, 31, 23, 59, 59).getTime();
const stamp = { at, day: dayStart(at) };
const event = (patch: Partial<Delta> = {}): Delta => ({
  ...stamp,
  environment: "machine-a",
  bytes: 100,
  kind: "record",
  direction: "received",
  ...patch,
});

describe("Traffic history reducer", () => {
  it("moves observed bytes only within their original bucket, tracks HTTP as a subset and keeps sent unclassified", () => {
    const original = makeBucket(hourStart(at));
    const next = makeBucket(hourStart(at + HOUR));
    applyDelta(original, event());
    applyDelta(
      original,
      event({
        kind: "classify",
        bytes: 70,
        category: "backgroundOnly",
        metadata: { project: "project-a", harness: "codex" },
      }),
    );
    applyDelta(
      original,
      event({
        bytes: 20,
        http: true,
        category: "onDemand",
        metadata: { project: "project-a", harness: "codex" },
      }),
    );
    applyDelta(
      original,
      event({ bytes: 10, direction: "sent", metadata: { project: "project-a", harness: "codex" } }),
    );
    expect(original.total).toEqual({
      ...emptyCounts(),
      received: 120n,
      sent: 10n,
      backgroundOnly: 70n,
      onDemand: 20n,
      unclassified: 30n,
      http: 20n,
    });
    expect(next.total).toEqual(emptyCounts());
    expect(
      original.rows.find((row) => row.project === "machine-a/project-a")?.counts.received,
    ).toBe(90n);
    expect(original.rows.find((row) => row.harness === UNKNOWN)?.counts.sent).toBe(10n);
    expect(parseBucket(original, original.start)).not.toBeNull();
  });
  it("preserves exact totals when an environment or late metadata exceeds the tuple cap", () => {
    const bucket = makeBucket(hourStart(at));
    for (let i = 0; i < 128; i++)
      applyDelta(bucket, event({ environment: `machine-${i}`, bytes: 1 }));
    applyDelta(bucket, event({ environment: "overflow-machine", bytes: 100 }));
    applyDelta(
      bucket,
      event({
        environment: "overflow-machine",
        kind: "classify",
        bytes: 70,
        category: "backgroundOnly",
        metadata: { project: "x", harness: "codex" },
      }),
    );
    applyDelta(
      bucket,
      event({
        environment: "machine-0",
        kind: "classify",
        bytes: 1,
        category: "onDemand",
        metadata: { project: "x", harness: "codex" },
      }),
    );
    expect(bucket.rows).toHaveLength(129);
    expect(bucket.total.received).toBe(228n);
    expect(bucket.total.backgroundOnly).toBe(70n);
    expect(bucket.rows.find((r) => r.machine === OVERFLOW)?.counts.backgroundOnly).toBe(70n);
    expect(bucket.rows.find((r) => r.machine === "machine-0")?.harness).toBe(UNKNOWN);
    expect(bucket.rows.every((r) => r.harness === UNKNOWN)).toBe(true);
    expect(parseBucket(bucket, bucket.start)).not.toBeNull();
  });
  it("retains exact bytes beyond safe integer, rejects unsafe counts and inconsistent persisted tuples", () => {
    const bucket = makeBucket(hourStart(at));
    applyDelta(bucket, event({ bytes: Number.MAX_SAFE_INTEGER }));
    applyDelta(bucket, event({ bytes: Number.MAX_SAFE_INTEGER }));
    applyDelta(bucket, event({ bytes: -1 }));
    applyDelta(
      bucket,
      event({
        bytes: 1,
        environment: "/private/path",
        category: "onDemand",
        http: true,
        metadata: { project: "/private/project", harness: "unknown-driver" },
      }),
    );
    expect(bucket.total.received).toBe(BigInt(Number.MAX_SAFE_INTEGER) * 2n + 1n);
    expect(bucket.rows.at(-1)).toMatchObject({
      machine: UNKNOWN,
      harness: UNKNOWN,
      project: UNKNOWN,
    });
    expect(parseBucket(bucket, bucket.start)).not.toBeNull();
    expect(
      parseBucket(
        { ...bucket, total: { ...bucket.total, http: bucket.total.received + 1n } },
        bucket.start,
      ),
    ).toBeNull();
    expect(
      parseBucket({ ...bucket, rows: [...bucket.rows, bucket.rows[0]] }, bucket.start),
    ).toBeNull();
    expect(CATEGORIES.reduce((sum, c) => sum + bucket.total[c], 0n)).toBe(bucket.total.received);
  });
  it("keeps unknown/mixed/overflow separate when matching combined filters, without assigning excluded rows", () => {
    const filters = { machine: "a", harness: "codex" };
    expect(matchTrafficRow({ machine: "a", harness: "codex", project: "a/p" }, filters)).toBe(
      "selected",
    );
    expect(matchTrafficRow({ machine: "a", harness: "", project: "" }, filters)).toBe(
      "unattributed",
    );
    expect(matchTrafficRow({ machine: "a", harness: "+", project: "" }, filters)).toBe(
      "unattributed",
    );
    expect(matchTrafficRow({ machine: "*", harness: "", project: "" }, filters)).toBe(
      "unattributed",
    );
    expect(matchTrafficRow({ machine: "b", harness: "", project: "" }, filters)).toBe("excluded");
    expect(matchTrafficRow({ machine: "a", harness: "claude", project: "" }, filters)).toBe(
      "excluded",
    );
    expect(matchTrafficRow({ machine: "*", harness: "", project: "" }, {})).toBe("selected");
  });
});
