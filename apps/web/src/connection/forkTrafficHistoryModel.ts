import type { ForkTrafficCategory } from "@t3tools/client-runtime/fork-socket-traffic";
import * as SecureRandom from "effect/crypto/SecureRandom";

export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
export const UNKNOWN = "";
export const OVERFLOW = "*";
export const MIXED = "+";
const LIMIT = 128;
const MAX_BYTES = (1n << 127n) - 1n;
export const CATEGORIES = [
  "onDemand",
  "backgroundOnly",
  "prefetch",
  "otherRpc",
  "unclassified",
] as const;
const FIELDS = ["received", "sent", ...CATEGORIES, "http"] as const;
export type Field = (typeof FIELDS)[number];
export type Counts = Record<Field, bigint>;
export type Dimension = "machine" | "harness" | "project";
export type Resolution = "hour" | "day";
export type Tuple = { machine: string; harness: string; project: string };
export type Row = Tuple & { counts: Counts };
export type Bucket = { start: number; generation: string; total: Counts; rows: Row[] };
export type Metadata = Readonly<{ project?: string; harness?: string }>;
export type Delta = Readonly<{
  at: number;
  day: number;
  environment: string;
  bytes: number;
  category?: ForkTrafficCategory;
  direction?: "received" | "sent";
  http?: boolean;
  metadata?: Metadata;
  kind: "record" | "classify";
}>;
const opaque = /^[a-zA-Z0-9_-]{1,128}$/;
const HARNESS = new Set([
  "codex",
  "claude",
  "grok",
  "cursor",
  "opencode",
  "antigravity",
  "pi",
  "githubCopilot",
  "muse",
  MIXED,
]);
export const safeId = (id: unknown): string =>
  typeof id === "string" && opaque.test(id) ? id : UNKNOWN;
const projectKey = (environment: string, project: unknown): string =>
  safeId(environment) && safeId(project) ? `${environment}/${safeId(project)}` : UNKNOWN;
const harnessKey = (harness: unknown): string =>
  typeof harness === "string" && HARNESS.has(harness) ? harness : UNKNOWN;
export const emptyCounts = (): Counts => ({
  received: 0n,
  sent: 0n,
  onDemand: 0n,
  backgroundOnly: 0n,
  prefetch: 0n,
  otherRpc: 0n,
  unclassified: 0n,
  http: 0n,
});
export const makeBucket = (start: number): Bucket => ({
  start,
  generation: SecureRandom.uuidV4Unsafe(),
  total: emptyCounts(),
  rows: [],
});
const overflowTuple: Tuple = { machine: OVERFLOW, harness: UNKNOWN, project: UNKNOWN };
export const hourStart = (at: number) => Math.floor(at / HOUR) * HOUR;
// Calendar keys use the desktop's local date at observation, not an instant at UTC midnight.
// Keep the original day key on a physical receipt even if decoding crosses midnight.
export function dayStart(at: number) {
  const local = new Date(at);
  return Date.UTC(local.getFullYear(), local.getMonth(), local.getDate());
}
export const bucketStart = (at: number, resolution: Resolution) =>
  resolution === "hour" ? hourStart(at) : dayStart(at);
export const oldestBucket = (now: number, resolution: Resolution, days = 90) =>
  bucketStart(now, resolution) - (resolution === "hour" ? 23 * HOUR : (days - 1) * DAY);
export function addCounts(target: Counts, source: Counts) {
  for (const f of FIELDS) target[f] += source[f];
}
const same = (a: Tuple, b: Tuple) =>
  a.machine === b.machine && a.harness === b.harness && a.project === b.project;
const find = (b: Bucket, t: Tuple) => b.rows.find((r) => same(r, t));
function allocate(b: Bucket, t: Tuple): Row | null {
  const existing = find(b, t);
  if (existing) return existing;
  if (t.machine !== OVERFLOW && b.rows.filter((r) => r.machine !== OVERFLOW).length >= LIMIT)
    return null;
  const fresh = { ...t, counts: emptyCounts() };
  b.rows.push(fresh);
  return fresh;
}
function tupleFor(d: Delta): Tuple {
  const machine = safeId(d.environment);
  return {
    machine,
    harness: d.direction === "sent" ? UNKNOWN : harnessKey(d.metadata?.harness),
    project: d.direction === "sent" ? UNKNOWN : projectKey(machine, d.metadata?.project),
  };
}
function moveCategory(c: Counts, amount: bigint, category: ForkTrafficCategory) {
  c.unclassified -= amount;
  c[category] += amount;
}
export function applyDelta(b: Bucket, d: Delta) {
  if (!Number.isSafeInteger(d.bytes) || d.bytes <= 0) return;
  const amount = BigInt(d.bytes);
  const category = d.category ?? "unclassified";
  const t = tupleFor(d);
  if (d.kind === "record") {
    const direction = d.direction ?? "received";
    const delta = emptyCounts();
    delta[direction] = amount;
    if (direction === "received") {
      delta[category] = amount;
      if (d.http) delta.http = amount;
    }
    const r = allocate(b, t) ?? allocate(b, overflowTuple);
    if (!r) return;
    addCounts(r.counts, delta);
    addCounts(b.total, delta);
    return;
  }
  if (category === "unclassified") return;
  const rawTuple = { machine: t.machine, harness: UNKNOWN, project: UNKNOWN };
  // Once a raw tuple overflowed, the bucket never frees its normal rows, so a later
  // correction cannot find a newly-created raw tuple and steal another receipt.
  const source = find(b, rawTuple) ?? find(b, overflowTuple);
  if (
    !source ||
    source.counts.unclassified < amount ||
    source.counts.received < amount ||
    b.total.unclassified < amount
  )
    return;
  moveCategory(b.total, amount, category);
  if (source.machine === OVERFLOW || same(rawTuple, t)) {
    moveCategory(source.counts, amount, category);
    return;
  }
  const target = allocate(b, t);
  if (!target) {
    moveCategory(source.counts, amount, category);
    return;
  }
  source.counts.unclassified -= amount;
  source.counts.received -= amount;
  target.counts.received += amount;
  target.counts[category] += amount;
}
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function validCounts(value: unknown): value is Counts {
  if (!record(value) || Object.keys(value).length !== FIELDS.length) return false;
  for (const f of FIELDS) {
    const n = value[f];
    if (typeof n !== "bigint" || n < 0n || n > MAX_BYTES) return false;
  }
  const c = value as Counts;
  return c.http <= c.received && CATEGORIES.reduce((s, k) => s + c[k], 0n) === c.received;
}
function validTuple(t: Record<string, unknown>): t is Record<string, unknown> & Tuple {
  const { machine, harness, project } = t;
  if (typeof machine !== "string" || typeof harness !== "string" || typeof project !== "string")
    return false;
  if (machine === OVERFLOW) return harness === UNKNOWN && project === UNKNOWN;
  if (machine !== UNKNOWN && safeId(machine) !== machine) return false;
  if (harness !== UNKNOWN && harnessKey(harness) !== harness) return false;
  if (project !== UNKNOWN) {
    const [env, id, ...rest] = project.split("/");
    if (rest.length || !env || !id || env !== machine || projectKey(machine, id) !== project)
      return false;
  }
  return true;
}
export function parseBucket(value: unknown, start: number): Bucket | null {
  if (
    !record(value) ||
    value.start !== start ||
    typeof value.generation !== "string" ||
    !/^[0-9a-f-]{36}$/.test(value.generation) ||
    !validCounts(value.total) ||
    !Array.isArray(value.rows) ||
    value.rows.length > LIMIT + 1
  )
    return null;
  const total = value.total;
  const sum = emptyCounts();
  const seen = new Set<string>();
  let normal = 0;
  for (const r of value.rows) {
    if (!record(r) || !validTuple(r) || !validCounts(r.counts)) return null;
    if (r.machine !== OVERFLOW && ++normal > LIMIT) return null;
    if ((r.harness !== UNKNOWN || r.project !== UNKNOWN) && r.counts.sent !== 0n) return null;
    const k = JSON.stringify([r.machine, r.harness, r.project]);
    if (seen.has(k)) return null;
    seen.add(k);
    addCounts(sum, r.counts);
  }
  if (FIELDS.some((f) => sum[f] !== total[f])) return null;
  return value as unknown as Bucket;
}
export type Filters = Readonly<{ machine?: string; harness?: string; project?: string }>;
export function matchTrafficRow(
  row: Tuple,
  filters: Filters,
): "selected" | "unattributed" | "excluded" {
  let uncertain = false;
  for (const dim of ["machine", "harness", "project"] as const) {
    const filter = filters[dim];
    if (filter === undefined) continue;
    const key = row[dim];
    if (key === filter) continue;
    if (key === UNKNOWN || key === OVERFLOW || key === MIXED || row.machine === OVERFLOW) {
      uncertain = true;
      continue;
    }
    return "excluded";
  }
  return uncertain ? "unattributed" : "selected";
}
