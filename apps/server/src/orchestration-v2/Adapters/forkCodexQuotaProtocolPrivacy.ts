import type { CodexAppServerProtocolLogEvent } from "effect-codex-app-server/protocol";

// Only correlation IDs are retained. The transport also correlates by String(id).
const idKey = (id: unknown): string | undefined => {
  if (typeof id === "number" && Number.isSafeInteger(id)) return String(id);
  if (typeof id === "string" && id.length > 0 && id.length <= 128) return id;
  return undefined;
};
const numericId = (id: string) => {
  const number = Number(id);
  return Number.isSafeInteger(number) && String(number) === id ? number : undefined;
};
const privateMethod = (method: string) => method.startsWith("account/");
const MAX_TRACKED_IDS = 128;

function makeDirectionFilter() {
  const ordinaryPending = new Set<string>();
  const privateIds = new Set<string>();
  let privateTraffic = false;
  let correlationCompromised = false;
  let protectedThrough = -Infinity;
  let unknownPrivateEvicted = false;
  const recordRequest = (id: string | undefined, isPrivate: boolean) => {
    if (isPrivate) {
      privateTraffic = true;
      if (id === undefined) {
        correlationCompromised = true;
        return;
      }
      ordinaryPending.delete(id);
      privateIds.add(id);
      if (privateIds.size > MAX_TRACKED_IDS) {
        const evicted = privateIds.values().next().value!;
        privateIds.delete(evicted);
        const number = numericId(evicted);
        if (number === undefined) unknownPrivateEvicted = true;
        else protectedThrough = Math.max(protectedThrough, number);
      }
      return;
    }
    if (id !== undefined && !privateIds.has(id)) {
      const number = numericId(id);
      // A late duplicate may arrive after an eviction: never promote a retired ID to ordinary.
      if (number === undefined ? unknownPrivateEvicted : number <= protectedThrough) return;
      ordinaryPending.add(id);
      if (ordinaryPending.size > MAX_TRACKED_IDS)
        ordinaryPending.delete(ordinaryPending.values().next().value!);
    }
  };
  return {
    recordRequest,
    notePrivate: () => {
      privateTraffic = true;
    },
    permitsUnknown: () => !privateTraffic,
    permitsResponse: (id: string | undefined) => {
      if (correlationCompromised || (id !== undefined && privateIds.has(id))) return false;
      if (id !== undefined && ordinaryPending.delete(id)) return true;
      // Unmatched, late, malformed or evicted responses become unloggable after private traffic.
      return !privateTraffic;
    },
    permitsDiagnostic: (id: string | undefined) =>
      !privateTraffic || (id !== undefined && ordinaryPending.has(id)),
  };
}

/** A bounded session-local filter: account diagnostics are not persisted, including late replies and errors. */
export function makeForkCodexQuotaProtocolPrivacy() {
  const clientRequests = makeDirectionFilter();
  const serverRequests = makeDirectionFilter();
  return (event: CodexAppServerProtocolLogEvent): boolean => {
    if (event.stage === "raw") return false;
    const request = event.direction === "outgoing" ? clientRequests : serverRequests;
    const response = event.direction === "incoming" ? clientRequests : serverRequests;
    const frame = event.payload;
    if (typeof frame !== "object" || frame === null || Array.isArray(frame))
      return response.permitsUnknown();
    const method = "method" in frame ? frame.method : undefined;
    const id = idKey("id" in frame ? frame.id : undefined);
    if (event.stage === "decode_failed") {
      // The transport logs only parse issue shape metadata here; never retain an uncorrelated ID.
      const diagnosticId = "requestId" in frame ? idKey(frame.requestId) : undefined;
      if (typeof method === "string" && privateMethod(method)) return false;
      return !("requestId" in frame) || response.permitsDiagnostic(diagnosticId);
    }
    if (typeof method === "string") {
      if (privateMethod(method)) {
        request.notePrivate();
        response.notePrivate();
        if ("id" in frame || event.direction === "outgoing") request.recordRequest(id, true);
        return false;
      }
      // A real method frame never has a result or error; don't let malformed replies masquerade as notifications.
      if ("result" in frame || "error" in frame) return response.permitsUnknown();
      if ("id" in frame) request.recordRequest(id, false);
      return true;
    }
    // Also reject an account-shaped result when a malformed peer mislabels its response ID.
    const result = "result" in frame ? frame.result : undefined;
    if (
      typeof result === "object" &&
      result !== null &&
      ["account", "accountId", "ordinaryUsageAllowed", "rateLimits", "rateLimitsByLimitId"].some(
        (key) => key in result,
      )
    )
      return false;
    return response.permitsResponse(id);
  };
}
