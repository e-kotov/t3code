import {
  createForkTrafficCounter,
  createForkTrafficReadership,
  createForkTrafficHttpFetch,
  isForkTrafficIdentity,
  type ForkTrafficDirection,
  type ForkTrafficThreadMetadata,
} from "@t3tools/client-runtime/fork-socket-traffic";
import { parseThreadKey, threadKey } from "@t3tools/client-runtime/state/entities";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import * as Atom from "effect/reactivity/Atom";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Option from "effect/Option";
import type { EnvironmentThreadState } from "@t3tools/client-runtime/state/threads";
import { createForkTrafficHistory } from "./forkTrafficHistory";
import { safeId, MIXED } from "./forkTrafficHistoryModel";
import { isElectron } from "../env";

// The feature's desktop capability is isolated from other Electron-only app behavior.
export const forkDesktopTrafficAvailable = isElectron;

// One desktop renderer's lifetime. Reconnects contribute to the same counters.
export const forkTrafficCounter = createForkTrafficCounter(Date.now());
export const forkTrafficHistory = forkDesktopTrafficAvailable
  ? createForkTrafficHistory(() => globalThis.indexedDB)
  : null;
if (
  forkTrafficHistory &&
  typeof window !== "undefined" &&
  typeof window.addEventListener === "function" &&
  typeof document !== "undefined" &&
  typeof document.addEventListener === "function"
) {
  const history = forkTrafficHistory;
  const flush = () => {
    void history.flush().catch(() => undefined);
  };
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush();
  });
  // Prune expired records at startup even on a quiet desktop.
  queueMicrotask(() => {
    void history.read(1).catch(() => undefined);
  });
}
export function forkTrafficRecordSocket(
  environmentId: string,
  direction: ForkTrafficDirection,
  bytes: number,
) {
  forkTrafficCounter.record(environmentId, direction, bytes);
  if (direction === "sent") forkTrafficHistory?.sent(environmentId, bytes);
}

const readership = createForkTrafficReadership();
const metadata = new Map<string, ForkTrafficThreadMetadata>();
let metadataGeneration = 0;
const metadataVersion = () => metadataGeneration;
const keyOf = (environmentId: string, threadId: string) =>
  JSON.stringify([environmentId, threadId]);
export const lookupForkTrafficThreadMetadata = (environmentId: string, threadId: string) =>
  metadata.get(keyOf(environmentId, threadId));
const harnesses: Readonly<Record<string, string>> = {
  codex: "codex",
  claudeAgent: "claude",
  grok: "grok",
  cursor: "cursor",
  opencode: "opencode",
  antigravity: "antigravity",
  pi: "pi",
  githubCopilot: "githubCopilot",
  muse: "muse",
};
function projectionMetadata(
  state: EnvironmentThreadState,
  threadId: ThreadId,
): ForkTrafficThreadMetadata | undefined {
  if (state.status !== "live" || Option.isNone(state.data)) return undefined;
  const projection = state.data.value;
  if (projection.thread.id !== threadId) return undefined;
  const project = safeId(projection.thread.projectId);
  const drivers = new Set(projection.providerThreads.map((thread) => thread.driver));
  const driver = drivers.size === 1 ? [...drivers][0] : undefined;
  const harness =
    drivers.size > 1
      ? MIXED
      : driver === undefined || !Object.hasOwn(harnesses, driver)
        ? undefined
        : harnesses[driver];
  if (!project && harness === undefined) return undefined;
  return { ...(project ? { project } : {}), ...(harness === undefined ? {} : { harness }) };
}

/** Observe only projections already being consumed by the ordinary or keep-alive reader. */
export function createForkTrafficMetadataStateAtom<E>(
  stateAtom: (
    environmentId: EnvironmentId,
    threadId: ThreadId,
  ) => Atom.Atom<AsyncResult.AsyncResult<EnvironmentThreadState, E>>,
) {
  // Lifecycle cleanup belongs to a stable dependency, not a projection evaluation.
  const lifetime = Atom.family((key: string) =>
    Atom.make((get) => {
      const { environmentId, threadId } = parseThreadKey(key);
      const cacheKey = keyOf(environmentId, threadId);
      get.addFinalizer(() => {
        if (metadata.delete(cacheKey)) metadataGeneration++;
      });
    }).pipe(Atom.setIdleTTL(0)),
  );
  const family = Atom.family((key: string) => {
    const { environmentId, threadId } = parseThreadKey(key);
    return Atom.make((get) => {
      get(lifetime(key));
      const state = get(stateAtom(environmentId, threadId));
      const cacheKey = keyOf(environmentId, threadId);
      const next = AsyncResult.isSuccess(state)
        ? projectionMetadata(state.value, threadId)
        : undefined;
      const old = metadata.get(cacheKey);
      if (next && (old || metadata.size < 4096)) {
        if (old?.project !== next.project || old?.harness !== next.harness) {
          metadata.set(cacheKey, next);
          metadataGeneration++;
        }
      } else if (metadata.delete(cacheKey)) metadataGeneration++;
      return state;
    }).pipe(Atom.setIdleTTL(0));
  });
  return (environmentId: EnvironmentId, threadId: ThreadId) =>
    isForkTrafficIdentity(environmentId, threadId)
      ? family(threadKey({ environmentId, threadId }))
      : stateAtom(environmentId, threadId);
}
export const forkTrafficAttribution = {
  version: readership.version,
  classifyThread: readership.classifyThread,
  classifyReceived: forkTrafficCounter.classifyReceived,
  ...(forkTrafficHistory
    ? {
        observePhysicalReceived: forkTrafficHistory.receive,
        metadataVersion,
        threadMetadata: lookupForkTrafficThreadMetadata,
      }
    : {}),
};

const holderAtom = (holder: "ordinary" | "keepAlive") =>
  Atom.family((key: string) =>
    Atom.make((get) => {
      const { environmentId, threadId } = parseThreadKey(key);
      get.addFinalizer(readership.retain(environmentId, threadId, holder));
    }).pipe(Atom.setIdleTTL(0)),
  );
const ordinaryHolder = holderAtom("ordinary");
const keepAliveHolder = holderAtom("keepAlive");
const unknownHolder = Atom.make<void>(undefined);

const forkTrafficOrdinaryReader = (environmentId: EnvironmentId, threadId: ThreadId) =>
  ordinaryHolder(threadKey({ environmentId, threadId }));
export const forkTrafficKeepAliveReader = (environmentId: EnvironmentId, threadId: ThreadId) =>
  isForkTrafficIdentity(environmentId, threadId)
    ? keepAliveHolder(threadKey({ environmentId, threadId }))
    : unknownHolder;

/** Ordinary and keep-alive consumers still mount the same underlying detail atom. */
export function createForkTrafficOrdinaryStateAtom<A>(
  stateAtom: (environmentId: EnvironmentId, threadId: ThreadId) => Atom.Atom<A>,
) {
  const family = Atom.family((key: string) => {
    const { environmentId, threadId } = parseThreadKey(key);
    return Atom.make((get) => {
      // A stable dependency remains attached across derived state reevaluations.
      get(forkTrafficOrdinaryReader(environmentId, threadId));
      return get(stateAtom(environmentId, threadId));
    }).pipe(Atom.setIdleTTL(0));
  });
  return (environmentId: EnvironmentId, threadId: ThreadId) =>
    isForkTrafficIdentity(environmentId, threadId)
      ? family(threadKey({ environmentId, threadId }))
      : stateAtom(environmentId, threadId);
}

const directFetch: typeof globalThis.fetch = (input, init) => globalThis.fetch(input, init);
export const forkTrafficFetch = forkDesktopTrafficAvailable
  ? createForkTrafficHttpFetch(
      directFetch,
      readership.classifyThread,
      forkTrafficCounter.recordHttp,
      forkTrafficHistory
        ? {
            metadataVersion,
            threadMetadata: lookupForkTrafficThreadMetadata,
            recordHttp: forkTrafficHistory.http,
          }
        : undefined,
    )
  : directFetch;
