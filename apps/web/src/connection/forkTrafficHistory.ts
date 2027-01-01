import type { ForkTrafficCategory } from "@t3tools/client-runtime/fork-socket-traffic";
import {
  dayStart,
  hourStart,
  type Bucket,
  type Delta,
  type Metadata,
  type Resolution,
  oldestBucket,
} from "./forkTrafficHistoryModel";
import {
  openTrafficHistory,
  persistTrafficDeltas,
  readTrafficBuckets,
  readTrafficIncompleteAt,
  type HistoryReceipt,
  type HistoryEntry,
  type IncompleteMarker,
  parseIncompleteMarker,
  mergeIncompleteMarkers,
} from "./forkTrafficHistoryStore";

const MAX_QUEUE = 8_192;
const FLUSH_MS = 1_000;
export type TrafficHistoryRead = {
  readonly buckets: readonly Bucket[];
  readonly incomplete: boolean;
  readonly updatedAt: number;
};

/** One local desktop renderer contributes only its observed physical receipts.
 * IndexedDB serializes committed transactions across windows; it does not share
 * counters with remote environments. Only numeric deltas and bounded opaque keys enter storage.
 */
export function createForkTrafficHistory(
  factory: () => IDBFactory,
  now: () => number = Date.now,
  databaseName?: string,
) {
  let db: Promise<IDBDatabase> | undefined;
  let queue: HistoryEntry[] = [];
  let flushing: Promise<void> | undefined;
  let inFlightCount = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let incompleteAt: IncompleteMarker | undefined;
  const incompleteKey = (databaseName ?? "t3code:fork-traffic-history-v1") + ":incomplete-at";
  function readLocalIncomplete(): IncompleteMarker | undefined {
    try {
      const raw = globalThis.localStorage.getItem(incompleteKey);
      if (raw === null) return undefined;
      return parseIncompleteMarker(JSON.parse(raw));
    } catch {
      return undefined;
    }
  }
  function markIncomplete() {
    const at = now();
    const day = dayStart(at);
    if (
      incompleteAt &&
      at >= incompleteAt.at &&
      at - incompleteAt.at < 60_000 &&
      day === incompleteAt.day &&
      hourStart(at) === hourStart(incompleteAt.at)
    )
      return;
    incompleteAt = mergeIncompleteMarkers(incompleteAt, { at, day }, readLocalIncomplete());
    try {
      globalThis.localStorage.setItem(incompleteKey, JSON.stringify(incompleteAt));
    } catch {
      /* IndexedDB marker will be attempted at the next successful flush. */
    }
  }
  const open = () => {
    if (db) return db;
    const opening = Promise.resolve().then(() => openTrafficHistory(factory(), databaseName));
    db = opening;
    void opening.then(
      (connection) => {
        connection.onversionchange = () => {
          connection.close();
          if (db === opening) db = undefined;
        };
      },
      () => {
        if (db === opening) db = undefined;
      },
    );
    return opening;
  };
  const cancelTimer = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  };
  const schedule = () => {
    if (timer !== undefined) return;
    timer = setTimeout(() => {
      timer = undefined;
      void flush().catch(() => undefined);
    }, FLUSH_MS);
  };
  const enqueue = (delta: Delta, receipt?: HistoryReceipt, initial = false) => {
    if (queue.length + inFlightCount >= MAX_QUEUE) {
      markIncomplete();
      return false;
    }
    queue.push({ delta, ...(receipt ? { receipt, initial } : {}) });
    schedule();
    return true;
  };
  const flush = async (prune = false): Promise<void> => {
    cancelTimer();
    if (flushing) {
      await flushing;
      if (queue.length > 0) return flush(prune);
      return;
    }
    if (queue.length === 0 && !prune) return;
    const batch = queue;
    queue = [];
    inFlightCount = batch.length;
    const running = (async () => {
      try {
        await persistTrafficDeltas(
          await open(),
          batch.filter((entry) => entry.receipt?.status !== "discarded"),
          now(),
          incompleteAt ?? readLocalIncomplete(),
        );
        for (const entry of batch)
          if (entry.initial && entry.receipt) entry.receipt.status = "committed";
      } catch (error) {
        // Never replay an uncertain write. An unavailable/corrupt store is explicitly incomplete,
        // and diagnostic failures must not change actual transport behavior.
        markIncomplete();
        for (const entry of batch)
          if (entry.initial && entry.receipt) entry.receipt.status = "discarded";
        throw error;
      }
    })();
    flushing = running;
    try {
      await running;
    } finally {
      if (flushing === running) flushing = undefined;
      inFlightCount = 0;
      if (queue.length > 0) schedule();
    }
  };
  const stamp = () => {
    const at = now();
    return { at, day: dayStart(at) };
  };
  const valid = (bytes: number) => Number.isSafeInteger(bytes) && bytes > 0;
  return {
    /** Physical received bytes start unknown. A correction cannot exceed the accepted receipt. */
    receive(environment: string, bytes: number) {
      if (!valid(bytes)) return undefined;
      const time = stamp();
      const receipt: HistoryReceipt = { status: "pending", generations: {} };
      if (
        !enqueue(
          { ...time, environment, bytes, kind: "record", direction: "received" },
          receipt,
          true,
        )
      )
        return undefined;
      let remaining = bytes;
      return (amount: number, category: ForkTrafficCategory, metadata?: Metadata) => {
        if (
          receipt.status === "discarded" ||
          !valid(amount) ||
          amount > remaining ||
          category === "unclassified"
        )
          return;
        remaining -= amount;
        enqueue(
          {
            ...time,
            environment,
            bytes: amount,
            category,
            kind: "classify",
            ...(metadata ? { metadata } : {}),
          },
          receipt,
        );
      };
    },
    sent(environment: string, bytes: number) {
      if (valid(bytes))
        enqueue({ ...stamp(), environment, bytes, kind: "record", direction: "sent" });
    },
    http(environment: string, bytes: number, category: ForkTrafficCategory, metadata?: Metadata) {
      if (valid(bytes))
        enqueue({
          ...stamp(),
          environment,
          bytes,
          kind: "record",
          direction: "received",
          category,
          http: true,
          ...(metadata ? { metadata } : {}),
        });
    },
    async read(days: number): Promise<TrafficHistoryRead> {
      // Flush only local observations. No requests to remote environments.
      await flush(true);
      const updatedAt = now();
      const resolution: Resolution = days === 1 ? "hour" : "day";
      const connection = await open();
      const [buckets, durableIncomplete] = await Promise.all([
        readTrafficBuckets(connection, resolution, days, updatedAt),
        readTrafficIncompleteAt(connection),
      ]);
      const observedIncomplete = mergeIncompleteMarkers(
        incompleteAt,
        readLocalIncomplete(),
        durableIncomplete,
      );
      const incomplete =
        observedIncomplete !== undefined &&
        (resolution === "day" ? observedIncomplete.day : observedIncomplete.at) >=
          oldestBucket(updatedAt, resolution, days);
      return { buckets, incomplete, updatedAt };
    },
    flush: () => flush(),
    async close() {
      try {
        await flush();
      } finally {
        cancelTimer();
        const connection = await db?.catch(() => undefined);
        connection?.close();
        db = undefined;
      }
    },
  };
}
