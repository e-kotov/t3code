import {
  createForkTrafficCounter,
  createForkTrafficReadership,
  createForkTrafficHttpFetch,
  isForkTrafficIdentity,
} from "@t3tools/client-runtime/fork-socket-traffic";
import { parseThreadKey, threadKey } from "@t3tools/client-runtime/state/entities";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import * as Atom from "effect/reactivity/Atom";
import { isElectron } from "../env";

// The feature's desktop capability is isolated from other Electron-only app behavior.
export const forkDesktopTrafficAvailable = isElectron;

// One desktop renderer's lifetime. Reconnects contribute to the same counters.
export const forkTrafficCounter = createForkTrafficCounter(Date.now());

const readership = createForkTrafficReadership();
export const forkTrafficAttribution = {
  version: readership.version,
  classifyThread: readership.classifyThread,
  classifyReceived: forkTrafficCounter.classifyReceived,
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
    )
  : directFetch;
