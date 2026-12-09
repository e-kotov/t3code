import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Ref from "effect/Ref";
import * as Semaphore from "effect/Semaphore";

import type { ConnectionCatalogDocument } from "../platform/storageDocument.ts";

/** The shape of each platform's catalog store, which caches the whole document. */
export interface CatalogStore<E> {
  readonly read: Effect.Effect<ConnectionCatalogDocument, E>;
  readonly update: (
    transform: (catalog: ConnectionCatalogDocument) => ConnectionCatalogDocument,
    sshTunnelClaim?: string,
  ) => Effect.Effect<void, E>;
}

/** Holds other windows and tabs off the catalog, as a Web Lock does. */
export type CatalogExclusion = <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>;

/**
 * Fork: a catalog store that never writes back a stale copy of another context's tokens.
 * Updates transform the stored document and credential reads take it fresh. `openStore`
 * builds the platform's own store with an empty cache, so its decoding and recovery still apply.
 */
export const makeFreshCatalogStore = Effect.fn("ForkCredentialCatalog.makeFreshCatalogStore")(
  function* <E, R>(
    openStore: Effect.Effect<CatalogStore<E>, never, R>,
    exclusion?: CatalogExclusion,
  ) {
    const context = yield* Effect.context<R>();
    const open = Effect.provideContext(openStore, context);
    const local = yield* Semaphore.make(1);
    const cache = yield* Ref.make(Option.none<ConnectionCatalogDocument>());
    // Waiting stays interruptible, but a section once entered runs to its end: the
    // platforms' native reads and writes ignore cancellation, so releasing early
    // would let a later pairing or removal be overwritten by a write still under way.
    const exclusive = <A>(effect: Effect.Effect<A, E>) => {
      const section = Effect.uninterruptible(effect);
      return local.withPermits(1)(exclusion === undefined ? section : exclusion(section));
    };
    const remember = (document: ConnectionCatalogDocument) => Ref.set(cache, Option.some(document));

    const readFresh = exclusive(
      open.pipe(
        Effect.flatMap((store) => store.read),
        Effect.tap(remember),
      ),
    );
    const read = Ref.get(cache).pipe(
      Effect.flatMap(Option.match({ onNone: () => readFresh, onSome: Effect.succeed })),
    );
    const update: CatalogStore<E>["update"] = (transform, sshTunnelClaim) =>
      exclusive(
        open.pipe(
          Effect.flatMap((store) =>
            store.update(transform, sshTunnelClaim).pipe(Effect.andThen(store.read)),
          ),
          Effect.flatMap(remember),
        ),
      );
    return { read, readFresh, readStored: readFresh, update };
  },
);
