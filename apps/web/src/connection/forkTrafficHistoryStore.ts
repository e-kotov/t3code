import {
  type Bucket,
  type Delta,
  type Resolution,
  applyDelta,
  bucketStart,
  oldestBucket,
  makeBucket,
  parseBucket,
  HOUR,
  DAY,
} from "./forkTrafficHistoryModel";

const STORES = ["hour", "day"] as const;
const DB_NAME = "t3code:fork-traffic-history-v1";
export type IncompleteMarker = Readonly<{ at: number; day: number }>;
export function parseIncompleteMarker(value: unknown): IncompleteMarker | undefined {
  if (typeof value !== "object" || value === null || !("at" in value) || !("day" in value))
    return undefined;
  const { at, day } = value;
  return typeof at === "number" &&
    Number.isSafeInteger(at) &&
    at > 0 &&
    typeof day === "number" &&
    Number.isSafeInteger(day) &&
    day % DAY === 0
    ? { at, day }
    : undefined;
}
export function mergeIncompleteMarkers(
  ...values: readonly (IncompleteMarker | undefined)[]
): IncompleteMarker | undefined {
  const valid = values.filter((marker): marker is IncompleteMarker => marker !== undefined);
  if (!valid.length) return undefined;
  return {
    at: Math.max(...valid.map((marker) => marker.at)),
    day: Math.max(...valid.map((marker) => marker.day)),
  };
}
export type HistoryReceipt = {
  status: "pending" | "committed" | "discarded";
  generations: Partial<Record<Resolution, string>>;
};
export type HistoryEntry = { delta: Delta; receipt?: HistoryReceipt; initial?: boolean };

export function openTrafficHistory(factory: IDBFactory, name = DB_NAME): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let abandoned = false;
    const r = factory.open(name, 1);
    r.onupgradeneeded = () => {
      for (const name of STORES) r.result.createObjectStore(name, { keyPath: "start" });
      r.result.createObjectStore("meta");
    };
    r.onsuccess = () => {
      const db = r.result;
      if (abandoned) {
        db.close();
        return;
      }
      resolve(db);
    };
    r.onerror = () => reject(r.error);
    r.onblocked = () => {
      abandoned = true;
      reject(new Error("Traffic history database blocked"));
    };
  });
}
function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error("Traffic history transaction aborted"));
  });
}

/** Read-modify-write transactions serialize across desktop windows. Do not retry an uncertain commit. */
export async function persistTrafficDeltas(
  db: IDBDatabase,
  entries: readonly HistoryEntry[],
  now: number,
  incompleteAt: IncompleteMarker | undefined,
) {
  const tx = db.transaction([...STORES, "meta"], "readwrite");
  const generations = new Map<HistoryReceipt, Partial<Record<Resolution, string>>>();
  const done = txDone(tx);
  try {
    const meta = tx.objectStore("meta");
    if (incompleteAt !== undefined) {
      const get = meta.get("incompleteAt");
      get.onsuccess = () => {
        const marker = mergeIncompleteMarkers(parseIncompleteMarker(get.result), incompleteAt);
        if (marker) meta.put(marker, "incompleteAt");
      };
    }
    for (const resolution of STORES) {
      const store = tx.objectStore(resolution);
      const oldest = oldestBucket(now, resolution);
      const newest = bucketStart(now, resolution);
      // A timezone change can shift a recorded local date by up to two calendar dates.
      const retainThrough = newest + (resolution === "day" ? 2 * DAY : 0);
      store.delete(IDBKeyRange.upperBound(oldest, true));
      store.delete(IDBKeyRange.lowerBound(retainThrough, true));
      const groups = new Map<number, HistoryEntry[]>();
      for (const entry of entries) {
        if (entry.receipt?.status === "discarded") continue;
        const d = entry.delta;
        const start = resolution === "hour" ? bucketStart(d.at, "hour") : d.day;
        if (
          !Number.isSafeInteger(start) ||
          start % (resolution === "hour" ? HOUR : DAY) !== 0 ||
          start < oldest ||
          start > retainThrough
        )
          continue;
        const list = groups.get(start) ?? [];
        list.push(entry);
        groups.set(start, list);
      }
      for (const [start, items] of groups) {
        const get = store.get(start);
        get.onsuccess = () => {
          try {
            const current =
              get.result === undefined ? makeBucket(start) : parseBucket(get.result, start);
            if (current === null) {
              tx.abort();
              return;
            }
            let modified = false;
            for (const item of items) {
              const { delta, receipt } = item;
              if (delta.kind === "classify") {
                // A pruned and recreated bucket cannot receive old receipt corrections, even
                // if the wall clock has rewound and its key is identical.
                const generation =
                  receipt &&
                  (generations.get(receipt)?.[resolution] ?? receipt.generations[resolution]);
                if (!generation || generation !== current.generation) continue;
              }
              applyDelta(current, delta);
              modified = true;
              if (item.initial && receipt) {
                const stamped = generations.get(receipt) ?? {};
                stamped[resolution] = current.generation;
                generations.set(receipt, stamped);
              }
            }
            if (parseBucket(current, start) === null) {
              tx.abort();
              return;
            }
            if (modified) store.put(current);
          } catch {
            tx.abort();
          }
        };
      }
    }
  } catch (error) {
    try {
      tx.abort();
    } catch {
      /* transaction may already have aborted */
    }
    await done.catch(() => undefined);
    throw error;
  }
  await done;
  for (const [receipt, stamps] of generations) Object.assign(receipt.generations, stamps);
}
export async function readTrafficIncompleteAt(
  db: IDBDatabase,
): Promise<IncompleteMarker | undefined> {
  const tx = db.transaction("meta", "readonly");
  const done = txDone(tx);
  const result = new Promise<unknown>((resolve, reject) => {
    const request = tx.objectStore("meta").get("incompleteAt");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const [value] = await Promise.all([result, done]);
  return parseIncompleteMarker(value);
}
export async function readTrafficBuckets(
  db: IDBDatabase,
  resolution: Resolution,
  days: number,
  now: number,
): Promise<Bucket[]> {
  const oldest = oldestBucket(now, resolution, days);
  const newest = bucketStart(now, resolution);
  const tx = db.transaction(resolution, "readonly");
  const done = txDone(tx);
  const result = new Promise<unknown[]>((resolve, reject) => {
    const request = tx.objectStore(resolution).getAll(IDBKeyRange.bound(oldest, newest), 90);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const [values] = await Promise.all([result, done]);
  return values.map((value) => {
    const start = (value as { start?: unknown } | null)?.start;
    if (
      typeof start !== "number" ||
      !Number.isSafeInteger(start) ||
      start % (resolution === "hour" ? HOUR : DAY) !== 0 ||
      start < oldest ||
      start > newest
    )
      throw new Error("Invalid traffic history bucket");
    const parsed = parseBucket(value, start);
    if (!parsed) throw new Error("Invalid traffic history bucket");
    return parsed;
  });
}
