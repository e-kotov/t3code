import type { EnvironmentConnectionPhase } from "@t3tools/client-runtime/connection";
import {
  type EnvironmentCatalogState,
  enabledEnvironmentIds,
} from "@t3tools/client-runtime/state/connections";
import { arrayElementsEqual } from "@t3tools/client-runtime/state/entities";
import {
  AuthOrchestrationReadScope,
  type AuthSessionState,
  sessionGrantsScope,
} from "@t3tools/contracts/auth";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Atom from "effect/reactivity/Atom";

/** Only explicitly authenticated, connected remote environments may keep hidden detail streams. */
export function createRemoteKeepAliveEnvironmentIdsAtom<E>(input: {
  readonly catalogValueAtom: Atom.Atom<EnvironmentCatalogState>;
  readonly localEnvironmentIds: (catalog: EnvironmentCatalogState) => ReadonlyArray<EnvironmentId>;
  readonly connectionPhaseAtom: (
    environmentId: EnvironmentId,
  ) => Atom.Atom<EnvironmentConnectionPhase | undefined>;
  readonly sessionStateAtom: (
    environmentId: EnvironmentId,
  ) => Atom.Atom<AsyncResult.AsyncResult<AuthSessionState, E>>;
}) {
  let previous: ReadonlyArray<EnvironmentId> = [];
  return Atom.make((get): ReadonlyArray<EnvironmentId> => {
    const catalog = get(input.catalogValueAtom);
    const localIds = new Set(input.localEnvironmentIds(catalog));
    const next: EnvironmentId[] = [];
    for (const environmentId of enabledEnvironmentIds(catalog)) {
      if (
        localIds.has(environmentId) ||
        get(input.connectionPhaseAtom(environmentId)) !== "connected"
      ) {
        continue;
      }
      const session = get(input.sessionStateAtom(environmentId));
      // Do not reuse stale grants while a replacement connection is being authenticated.
      if (
        AsyncResult.isSuccess(session) &&
        !session.waiting &&
        session.value.auth.policy !== "unsafe-no-auth" &&
        sessionGrantsScope(session.value, AuthOrchestrationReadScope)
      ) {
        next.push(environmentId);
      }
    }
    if (arrayElementsEqual(previous, next)) return previous;
    previous = next;
    return next;
  }).pipe(Atom.withLabel("web-remote-keep-alive-environment-ids"));
}
