import type * as Socket from "effect/socket/Socket";
import { ORCHESTRATION_V2_WS_METHODS } from "@t3tools/contracts/orchestrationV2";
import * as Context from "effect/Context";
import * as Fiber from "effect/Fiber";

export type ForkTrafficDirection = "received" | "sent";
export type ForkSocketTrafficReporter = (
  environmentId: string,
  direction: ForkTrafficDirection,
  bytes: number,
) => void;

export interface ForkTrafficBytes {
  readonly received: bigint;
  readonly sent: bigint;
}

export type ForkTrafficReceived = Readonly<Record<ForkTrafficCategory, bigint>> & {
  readonly http: bigint;
};

export interface ForkTrafficSnapshot {
  readonly since: number;
  readonly environments: ReadonlyArray<ForkTrafficBytes & { readonly environmentId: string }>;
  readonly other: ForkTrafficBytes;
  readonly total: ForkTrafficBytes;
  readonly received: {
    readonly environments: ReadonlyArray<ForkTrafficReceived & { readonly environmentId: string }>;
    readonly other: ForkTrafficReceived;
    readonly total: ForkTrafficReceived;
  };
}

// Count UTF-8 bytes without allocating a second copy of a potentially large streamed message.
// The WebSocket API encodes unpaired UTF-16 surrogates as U+FFFD.
export function socketPayloadBytes(data: unknown): number {
  if (typeof data === "string") {
    let bytes = 0;
    for (let i = 0; i < data.length; i++) {
      const code = data.charCodeAt(i);
      if (code < 0x80) bytes += 1;
      else if (code < 0x800) bytes += 2;
      else if (
        code >= 0xd800 &&
        code <= 0xdbff &&
        data.charCodeAt(i + 1) >= 0xdc00 &&
        data.charCodeAt(i + 1) <= 0xdfff
      ) {
        bytes += 4;
        i++;
      } else bytes += 3;
    }
    return bytes;
  }
  if (ArrayBuffer.isView(data)) return data.byteLength;
  if (data instanceof ArrayBuffer) return data.byteLength;
  if (typeof Blob !== "undefined" && data instanceof Blob) return data.size;
  if (typeof SharedArrayBuffer !== "undefined" && data instanceof SharedArrayBuffer)
    return data.byteLength;
  return 0;
}

/** One existing browser socket only, not a global WebSocket or fetch monkey patch. */
function observeForkSocketTraffic(
  socket: Pick<Socket.WebSocketLike, "send" | "readyState" | "addEventListener">,
  report: (direction: ForkTrafficDirection, bytes: number) => void,
  received?: (data: unknown, bytes: number) => void,
): void {
  const reportPayload = (direction: ForkTrafficDirection, data: unknown) => {
    try {
      const bytes = socketPayloadBytes(data);
      report(direction, bytes);
      if (direction === "received") received?.(data, bytes);
    } catch {
      // A missed physical frame invalidates the parser-to-frame pairing for this socket.
      if (direction === "received") {
        try {
          received?.(undefined, 0);
        } catch {
          /* Diagnostics must remain fail-open. */
        }
      }
    }
  };
  try {
    socket.addEventListener("message", (event) => {
      reportPayload("received", event.data);
    });
    const send = socket.send.bind(socket);
    socket.send = (data) => {
      let open = false;
      try {
        open = socket.readyState === 1;
      } catch {
        // If the platform cannot report state, do not claim a submitted payload.
      }
      send(data);
      // Closed sockets silently discard sends. OPEN means the payload was submitted to the
      // browser's socket, not that it was actually received or acknowledged by the peer.
      if (open) reportPayload("sent", data);
    };
  } catch {
    // If a platform does not allow observation of its socket, leave its transport usable.
  }
}

export function observeForkRemoteSocketTraffic(
  socket: Pick<Socket.WebSocketLike, "send" | "readyState" | "addEventListener">,
  target: { readonly _tag: string; readonly environmentId: string },
  report?: ForkSocketTrafficReporter,
  received?: (data: unknown, bytes: number) => void,
): void {
  if (report === undefined || target._tag === "PrimaryConnectionTarget") return;
  observeForkSocketTraffic(
    socket,
    (direction, bytes) => report(target.environmentId, direction, bytes),
    received,
  );
}

const MAX_ENVIRONMENTS = 128;

type MutableTrafficReceived = Record<ForkTrafficCategory | "http", bigint>;
type TrafficEntry = { received: bigint; sent: bigint; breakdown: MutableTrafficReceived };
const empty = (): TrafficEntry => ({
  received: 0n,
  sent: 0n,
  breakdown: {
    onDemand: 0n,
    backgroundOnly: 0n,
    prefetch: 0n,
    otherRpc: 0n,
    unclassified: 0n,
    http: 0n,
  },
});
const totals = ({ received, sent }: TrafficEntry): ForkTrafficBytes => ({ received, sent });

/** Window-local counters only; no payload, URL, credential, or environment name is retained. */
export function createForkTrafficCounter(since: number, maxEnvironments = MAX_ENVIRONMENTS) {
  const environments = new Map<string, TrafficEntry>();
  const other = empty();
  const total = empty();
  const entryFor = (environmentId: string): TrafficEntry => {
    let entry = environments.get(environmentId);
    if (entry === undefined && environments.size < maxEnvironments) {
      entry = empty();
      environments.set(environmentId, entry);
    }
    return entry ?? other;
  };
  const valid = (bytes: number) => Number.isSafeInteger(bytes) && bytes > 0;
  return {
    record(environmentId: string, direction: ForkTrafficDirection, bytes: number) {
      if (!valid(bytes)) return;
      const entry = entryFor(environmentId);
      const amount = BigInt(bytes);
      entry[direction] += amount;
      total[direction] += amount;
      if (direction === "received") {
        entry.breakdown.unclassified += amount;
        total.breakdown.unclassified += amount;
      }
    },
    // Classification moves already observed physical bytes, never adds to the total.
    classifyReceived(environmentId: string, bytes: number, category: ForkTrafficCategory) {
      if (!valid(bytes) || category === "unclassified") return;
      const entry = environments.get(environmentId) ?? other;
      const amount = BigInt(bytes);
      if (entry.breakdown.unclassified < amount || total.breakdown.unclassified < amount) return;
      entry.breakdown.unclassified -= amount;
      total.breakdown.unclassified -= amount;
      entry.breakdown[category] += amount;
      total.breakdown[category] += amount;
    },
    recordHttp(environmentId: string, bytes: number, category: ForkTrafficCategory) {
      if (!valid(bytes)) return;
      const entry = entryFor(environmentId);
      const amount = BigInt(bytes);
      for (const target of [entry, total]) {
        target.received += amount;
        target.breakdown[category] += amount;
        target.breakdown.http += amount;
      }
    },
    snapshot(): ForkTrafficSnapshot {
      return {
        since,
        environments: [...environments].map(([environmentId, entry]) => ({
          environmentId,
          ...totals(entry),
        })),
        other: totals(other),
        total: totals(total),
        received: {
          environments: [...environments].map(([environmentId, entry]) => ({
            environmentId,
            ...entry.breakdown,
          })),
          other: { ...other.breakdown },
          total: { ...total.breakdown },
        },
      };
    },
  };
}

/** Rows are ordered by exact total bytes, then environment ID, without mutating the snapshot. */
export function sortForkTrafficEnvironments(environments: ForkTrafficSnapshot["environments"]) {
  return [...environments].sort((a, b) => {
    const left = a.sent + a.received;
    const right = b.sent + b.received;
    return left === right ? a.environmentId.localeCompare(b.environmentId) : left > right ? -1 : 1;
  });
}

export function formatForkTrafficBytes(bytes: bigint, locale: string): string {
  const units = ["B", "KiB", "MiB", "GiB", "TiB"];
  let unitIndex = 0;
  let divisor = 1n;
  while (unitIndex < units.length - 1 && bytes >= divisor * 1024n) {
    divisor *= 1024n;
    unitIndex++;
  }
  const rounded = (bytes * 100n + divisor / 2n) / divisor;
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(Number(rounded) / 100)} ${units[unitIndex]}`;
}
export type ForkTrafficCategory =
  | "onDemand"
  | "backgroundOnly"
  | "prefetch"
  | "otherRpc"
  | "unclassified";

/** Limit diagnostic identity retention; do not hash or truncate unknown identities. */
export function isForkTrafficIdentity(environmentId: string, threadId: string): boolean {
  return environmentId.length <= 512 && threadId.length <= 512;
}

/** Only live holder identities, not thread contents. An overflow is always unknown. */
export function createForkTrafficReadership(maxEntries = 4096) {
  type Holders = { ordinary: number; keepAlive: number };
  const entries = new Map<string, Holders>();
  let overflow = 0;
  let generation = 0;
  const keyOf = (environmentId: string, threadId: string) =>
    JSON.stringify([environmentId, threadId]);
  const role = (entry: Holders | undefined): ForkTrafficCategory =>
    entry?.ordinary ? "onDemand" : entry?.keepAlive ? "backgroundOnly" : "unclassified";
  const retainUnknown = () => {
    if (overflow++ === 0) generation++;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      if (--overflow === 0) generation++;
    };
  };
  return {
    version: () => generation,
    classifyThread(environmentId: string, threadId: string): ForkTrafficCategory {
      if (overflow !== 0 || !isForkTrafficIdentity(environmentId, threadId)) return "unclassified";
      return role(entries.get(keyOf(environmentId, threadId)));
    },
    retain(environmentId: string, threadId: string, holder: "ordinary" | "keepAlive"): () => void {
      if (!isForkTrafficIdentity(environmentId, threadId)) return retainUnknown();
      const key = keyOf(environmentId, threadId);
      let entry = entries.get(key);
      if (entry === undefined) {
        if (entries.size >= maxEntries) return retainUnknown();
        entry = { ordinary: 0, keepAlive: 0 };
        entries.set(key, entry);
      }
      const retained = entry;
      const before = role(retained);
      retained[holder]++;
      if (before !== role(retained)) generation++;
      let released = false;
      return () => {
        if (released) return;
        released = true;
        const beforeRelease = role(retained);
        retained[holder]--;
        if (beforeRelease !== role(retained)) generation++;
        if (retained.ordinary === 0 && retained.keepAlive === 0) entries.delete(key);
      };
    },
  };
}

export type ForkTrafficThreadMetadata = Readonly<{ project?: string; harness?: string }>;
export type ForkTrafficReceipt = (
  bytes: number,
  category: ForkTrafficCategory,
  metadata?: ForkTrafficThreadMetadata,
) => void;

export interface ForkTrafficAttribution {
  readonly observePhysicalReceived?: (
    environmentId: string,
    bytes: number,
  ) => ForkTrafficReceipt | undefined;
  readonly metadataVersion?: () => number;
  readonly threadMetadata?: (
    environmentId: string,
    threadId: string,
  ) => ForkTrafficThreadMetadata | undefined;
  readonly version: () => number;
  readonly classifyThread: (environmentId: string, threadId: string) => ForkTrafficCategory;
  readonly classifyReceived: (
    environmentId: string,
    bytes: number,
    category: ForkTrafficCategory,
  ) => void;
}

type FrameMeta = {
  readonly bytes: number;
  readonly part: boolean;
  readonly version: number;
  readonly history?: ForkTrafficReceipt;
  readonly metadataVersion?: number;
};
type RequestKind =
  | { readonly threadId: string; readonly kind: "subscribe" | "onDemand" }
  | "onDemand"
  | "otherRpc"
  | "unclassified";
const onDemandMethods: ReadonlySet<string> = new Set([
  ORCHESTRATION_V2_WS_METHODS.getThreadProjection,
  ORCHESTRATION_V2_WS_METHODS.getTurnItem,
  ORCHESTRATION_V2_WS_METHODS.getFullThreadDiff,
  ORCHESTRATION_V2_WS_METHODS.getTurnDiff,
  ORCHESTRATION_V2_WS_METHODS.searchThread,
  ORCHESTRATION_V2_WS_METHODS.searchThreadStream,
  ORCHESTRATION_V2_WS_METHODS.subscribeCommandOutput,
]);
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;
const isRequestId = (id: unknown): id is string | number =>
  (typeof id === "string" && id.length <= 512) ||
  (typeof id === "number" && Number.isSafeInteger(id));

/**
 * Receives only physical frame counts and existing serializer envelopes, not retained bodies.
 * The joiner emits a synthetic Pong for each marked part. Keep the marker overhead unknown,
 * and classify only when the joined bytes agree exactly. Ambiguous/mixed/malformed frames
 * and receipt-to-decode ownership changes remain in the already counted unknown bucket.
 */
export function createForkSocketAttribution(
  environmentId: string,
  attribution: ForkTrafficAttribution,
) {
  const queue: FrameMeta[] = [];
  const requests = new Map<string | number, RequestKind>();
  let pendingBytes = 0;
  let pendingVersion: number | undefined;
  let pendingHistory: Array<{
    receipt: ForkTrafficReceipt;
    bytes: number;
    metadataVersion?: number;
  }> = [];
  let pendingHistoryOverflow = false;
  let enabled = true;
  const disable = () => {
    enabled = false;
    queue.length = 0;
    requests.clear();
    pendingBytes = 0;
    pendingVersion = undefined;
    pendingHistory = [];
    pendingHistoryOverflow = false;
  };
  return {
    disable,
    received(data: unknown, bytes: number) {
      // Record the physical frame even if parser pairing has been disabled.
      let history: ForkTrafficReceipt | undefined;
      let metadataVersion: number | undefined;
      try {
        if (Number.isSafeInteger(bytes) && bytes > 0)
          history = attribution.observePhysicalReceived?.(environmentId, bytes);
        metadataVersion = attribution.metadataVersion?.();
      } catch {
        /* History must not affect the transport. */
      }
      if (!enabled) return;
      if (typeof data !== "string" || queue.length >= 512) {
        disable();
        return;
      }
      try {
        queue.push({
          bytes,
          part: data.startsWith("\u001e"),
          version: attribution.version(),
          ...(history ? { history } : {}),
          ...(metadataVersion !== undefined ? { metadataVersion } : {}),
        });
      } catch {
        disable();
      }
    },
    encoded(message: unknown) {
      if (!enabled || !isRecord(message)) return;
      if (message._tag === "Interrupt" && isRequestId(message.requestId)) {
        requests.delete(message.requestId);
      }
      if (message._tag !== "Request" || !isRequestId(message.id) || typeof message.tag !== "string")
        return;
      if (requests.has(message.id)) {
        disable();
        return;
      }
      if (requests.size >= 1024) return;
      const threadId =
        isRecord(message.payload) &&
        typeof message.payload.threadId === "string" &&
        message.payload.threadId.length <= 512
          ? message.payload.threadId
          : undefined;
      const kind =
        message.tag === ORCHESTRATION_V2_WS_METHODS.subscribeThread
          ? threadId === undefined
            ? "unclassified"
            : { threadId, kind: "subscribe" as const }
          : onDemandMethods.has(message.tag)
            ? threadId === undefined
              ? "onDemand"
              : { threadId, kind: "onDemand" as const }
            : "otherRpc";
      requests.set(message.id, kind);
    },
    decoded(data: unknown, messages: ReadonlyArray<unknown>) {
      if (!enabled) return;
      const frame = queue.shift();
      if (frame === undefined) {
        disable();
        return;
      }
      const version =
        pendingVersion === undefined || pendingVersion === frame.version ? frame.version : -1;
      if (frame.part) {
        if (messages.length !== 1 || !isRecord(messages[0]) || messages[0]._tag !== "Pong") {
          disable();
          return;
        }
        pendingBytes += Math.max(0, frame.bytes - 1);
        if (!Number.isSafeInteger(pendingBytes)) {
          disable();
          return;
        }
        pendingVersion = version;
        if (frame.history && !pendingHistoryOverflow) {
          if (pendingHistory.length >= 512) {
            pendingHistory = [];
            pendingHistoryOverflow = true;
          } else
            pendingHistory.push({
              receipt: frame.history,
              bytes: Math.max(0, frame.bytes - 1),
              ...(frame.metadataVersion !== undefined
                ? { metadataVersion: frame.metadataVersion }
                : {}),
            });
        }
        return;
      }
      const bytes = pendingBytes + frame.bytes;
      const historyParts = pendingHistory;
      const historyOverflow = pendingHistoryOverflow;
      pendingHistory = [];
      pendingHistoryOverflow = false;
      pendingBytes = 0;
      pendingVersion = undefined;
      const message = messages.length === 1 && isRecord(messages[0]) ? messages[0] : undefined;
      if (
        message !== undefined &&
        (message._tag === "Chunk" || message._tag === "Exit") &&
        isRequestId(message.requestId) &&
        typeof data === "string" &&
        socketPayloadBytes(data) === bytes
      ) {
        const request = requests.get(message.requestId);
        if (request !== undefined) {
          const category =
            typeof request === "string"
              ? request
              : request.kind === "onDemand"
                ? "onDemand"
                : version === attribution.version()
                  ? attribution.classifyThread(environmentId, request.threadId)
                  : "unclassified";
          attribution.classifyReceived(environmentId, bytes, category);
          // The existing physical total remains authoritative. Keep the split marker unknown,
          // and attribute only receipts belonging to this exact verified envelope.
          try {
            const currentVersion = attribution.metadataVersion?.();
            const metadata =
              typeof request !== "string" &&
              currentVersion !== undefined &&
              frame.metadataVersion === currentVersion &&
              !historyOverflow &&
              historyParts.every((part) => part.metadataVersion === currentVersion)
                ? attribution.threadMetadata?.(environmentId, request.threadId)
                : undefined;
            if (!historyOverflow)
              for (const part of historyParts) part.receipt(part.bytes, category, metadata);
            frame.history?.(frame.bytes, category, metadata);
          } catch {
            /* History must not affect transport. */
          }
        }
      }
      for (const item of messages) {
        if (!isRecord(item)) continue;
        if (item._tag === "Exit" && isRequestId(item.requestId)) requests.delete(item.requestId);
        if (item._tag === "Defect" || item._tag === "ClientProtocolError") requests.clear();
      }
    },
  };
}

/** Set only around the actual authenticated thread HTTP request, not credential renewal. */
export const ForkTrafficHttpRequest = Context.Reference<{
  readonly environmentId: string;
  readonly threadId: string;
  readonly url: string;
  readonly kind: "snapshot" | "history" | "prefetch";
} | null>("fork/traffic/httpRequest", { defaultValue: () => null });

export const ForkTrafficHttpPrefetch = Context.Reference<boolean>("fork/traffic/httpPrefetch", {
  defaultValue: () => false,
});

/** Effect's existing JSON reader consumes this very arrayBuffer once. Never clone or read it here. */
function observeForkHttpBody(response: Response, report: (bytes: number) => void): Response {
  try {
    const read = response.arrayBuffer.bind(response);
    let counted = false;
    response.arrayBuffer = async () => {
      const body = await read();
      if (!counted) {
        counted = true;
        try {
          report(body.byteLength);
        } catch {
          // Local accounting must not affect response consumption.
        }
      }
      return body;
    };
  } catch {
    // A non-writable response remains usable, but its body is not measured.
  }
  return response;
}

/** Scope is captured before fetch so opening or closing a reader cannot relabel a response. */
export function createForkTrafficHttpFetch(
  fetch: typeof globalThis.fetch,
  classifyThread: ForkTrafficAttribution["classifyThread"],
  recordHttp: (environmentId: string, bytes: number, category: ForkTrafficCategory) => void,
  history?: {
    metadataVersion: () => number;
    threadMetadata: (
      environmentId: string,
      threadId: string,
    ) => ForkTrafficThreadMetadata | undefined;
    recordHttp: (
      environmentId: string,
      bytes: number,
      category: ForkTrafficCategory,
      metadata?: ForkTrafficThreadMetadata,
    ) => void;
  },
): typeof globalThis.fetch {
  return (input, init) => {
    let observedMetadataVersion: number | undefined;
    try {
      observedMetadataVersion = history?.metadataVersion();
    } catch {
      /* Optional metadata cannot disable byte counting. */
    }
    let observation:
      | {
          readonly environmentId: string;
          readonly category: ForkTrafficCategory;
          readonly threadId: string;
          readonly metadataVersion?: number;
        }
      | undefined;
    try {
      const fiber = Fiber.getCurrent();
      const scope = fiber === undefined ? null : Context.get(fiber.context, ForkTrafficHttpRequest);
      const url = input instanceof Request ? input.url : String(input);
      const method = init?.method ?? (input instanceof Request ? input.method : "GET");
      if (
        scope !== null &&
        method.toUpperCase() === "GET" &&
        new URL(url).href === new URL(scope.url).href
      ) {
        observation = {
          environmentId: scope.environmentId,
          threadId: scope.threadId,
          category:
            scope.kind === "prefetch"
              ? "prefetch"
              : scope.kind === "history"
                ? "onDemand"
                : classifyThread(scope.environmentId, scope.threadId),
          ...(observedMetadataVersion !== undefined
            ? { metadataVersion: observedMetadataVersion }
            : {}),
        };
      }
    } catch {
      // Diagnostics must not change the request.
    }
    const response = fetch(input, init);
    if (observation === undefined) return response;
    const { environmentId, category, threadId, metadataVersion } = observation;
    return response.then((value) =>
      value.redirected
        ? value
        : observeForkHttpBody(value, (bytes) => {
            const classified = value.ok ? category : "unclassified";
            recordHttp(environmentId, bytes, classified);
            try {
              const metadata =
                value.ok &&
                history &&
                metadataVersion !== undefined &&
                metadataVersion === history.metadataVersion()
                  ? history.threadMetadata(environmentId, threadId)
                  : undefined;
              history?.recordHttp(environmentId, bytes, classified, metadata);
            } catch {
              /* History must not affect response consumption. */
            }
          }),
    );
  };
}
