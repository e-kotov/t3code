import type * as Socket from "effect/socket/Socket";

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

export interface ForkTrafficSnapshot {
  readonly since: number;
  readonly environments: ReadonlyArray<ForkTrafficBytes & { readonly environmentId: string }>;
  readonly other: ForkTrafficBytes;
  readonly total: ForkTrafficBytes;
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
): void {
  const reportPayload = (direction: ForkTrafficDirection, data: unknown) => {
    try {
      report(direction, socketPayloadBytes(data));
    } catch {
      // Local diagnostics must not interfere with the transport.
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
): void {
  if (report === undefined || target._tag === "PrimaryConnectionTarget") return;
  observeForkSocketTraffic(socket, (direction, bytes) =>
    report(target.environmentId, direction, bytes),
  );
}

const MAX_ENVIRONMENTS = 128;

type MutableTrafficBytes = { received: bigint; sent: bigint };
const empty = (): MutableTrafficBytes => ({ received: 0n, sent: 0n });

/** Window-local counters only; no payload, URL, credential, or environment name is retained. */
export function createForkTrafficCounter(since: number, maxEnvironments = MAX_ENVIRONMENTS) {
  const environments = new Map<string, MutableTrafficBytes>();
  const other = empty();
  const total = empty();
  return {
    record(environmentId: string, direction: ForkTrafficDirection, bytes: number) {
      if (!Number.isSafeInteger(bytes) || bytes <= 0) return;
      let entry = environments.get(environmentId);
      if (entry === undefined && environments.size < maxEnvironments) {
        entry = empty();
        environments.set(environmentId, entry);
      }
      const amount = BigInt(bytes);
      (entry ?? other)[direction] += amount;
      total[direction] += amount;
    },
    snapshot(): ForkTrafficSnapshot {
      return {
        since,
        environments: [...environments].map(([environmentId, bytes]) => ({
          environmentId,
          ...bytes,
        })),
        other: { ...other },
        total: { ...total },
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
