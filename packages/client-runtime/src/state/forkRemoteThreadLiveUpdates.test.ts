import { AuthOrchestrationReadScope, type AuthSessionState } from "@t3tools/contracts/auth";
import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import * as Option from "effect/Option";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Atom from "effect/reactivity/Atom";
import * as AtomRegistry from "effect/reactivity/AtomRegistry";
import { expect, it } from "vite-plus/test";

import { BearerConnectionProfile, type ConnectionCatalogEntry } from "../connection/catalog.ts";
import { BearerConnectionTarget } from "../connection/model.ts";
import type { EnvironmentConnectionPhase } from "../connection/presentation.ts";
import type { EnvironmentCatalogState } from "./connections.ts";
import { createRemoteKeepAliveEnvironmentIdsAtom } from "./forkRemoteThreadLiveUpdates.ts";

const LOCAL = EnvironmentId.make("local");
const REMOTE = EnvironmentId.make("remote");
const OTHER = EnvironmentId.make("other");

function entry(
  environmentId: EnvironmentId,
  overrides: Partial<ConnectionCatalogEntry> = {},
): readonly [EnvironmentId, ConnectionCatalogEntry] {
  return [
    environmentId,
    {
      target: new BearerConnectionTarget({
        environmentId,
        label: environmentId,
        connectionId: environmentId,
      }),
      profile: Option.some(
        new BearerConnectionProfile({
          connectionId: environmentId,
          environmentId,
          label: environmentId,
          httpBaseUrl: "https://fixture.example",
          wsBaseUrl: "wss://fixture.example",
        }),
      ),
      enabled: true,
      ...overrides,
    },
  ];
}

const allowed: AuthSessionState = {
  authenticated: true,
  auth: {
    policy: "remote-reachable",
    bootstrapMethods: ["one-time-token"],
    sessionMethods: ["bearer-access-token"],
    sessionCookieName: "test",
  },
  scopes: [AuthOrchestrationReadScope],
};

it("keeps the eligible environment array stable and rejects stale or denied sessions", () => {
  const registry = AtomRegistry.make();
  using _registry = { [Symbol.dispose]: () => registry.dispose() };
  const catalog = Atom.make<EnvironmentCatalogState>({
    isReady: true,
    entries: new Map([entry(LOCAL), entry(REMOTE), entry(OTHER, { enabled: false })]),
  }).pipe(Atom.keepAlive);
  const phases = Atom.family((_id: EnvironmentId) =>
    Atom.make<EnvironmentConnectionPhase | undefined>("connected").pipe(Atom.keepAlive),
  );
  const sessions = Atom.family((_id: EnvironmentId) =>
    Atom.make<AsyncResult.AsyncResult<AuthSessionState>>(AsyncResult.initial()).pipe(
      Atom.keepAlive,
    ),
  );
  const eligible = createRemoteKeepAliveEnvironmentIdsAtom({
    catalogValueAtom: catalog,
    localEnvironmentIds: () => [LOCAL],
    connectionPhaseAtom: phases,
    sessionStateAtom: sessions,
  });

  for (const id of [LOCAL, REMOTE, OTHER]) {
    registry.set(sessions(id), AsyncResult.success(allowed));
  }
  const first = registry.get(eligible);
  expect(first).toEqual([REMOTE]);
  registry.set(catalog, {
    isReady: true,
    entries: new Map([entry(LOCAL), entry(REMOTE), entry(OTHER, { unsupportedReason: "old" })]),
  });
  expect(registry.get(eligible)).toBe(first);
  registry.set(sessions(REMOTE), AsyncResult.success(allowed));
  expect(registry.get(eligible)).toBe(first);

  registry.set(sessions(REMOTE), AsyncResult.success(allowed, { waiting: true }));
  expect(registry.get(eligible)).toEqual([]);
  registry.set(sessions(REMOTE), AsyncResult.success({ ...allowed, authenticated: false }));
  expect(registry.get(eligible)).toEqual([]);
  registry.set(sessions(REMOTE), AsyncResult.success({ ...allowed, scopes: [] }));
  expect(registry.get(eligible)).toEqual([]);
  registry.set(
    sessions(REMOTE),
    AsyncResult.success({ ...allowed, auth: { ...allowed.auth, policy: "unsafe-no-auth" } }),
  );
  expect(registry.get(eligible)).toEqual([]);
  registry.set(sessions(REMOTE), AsyncResult.success(allowed));
  expect(registry.get(eligible)).toEqual([REMOTE]);
  registry.set(phases(REMOTE), "connecting");
  expect(registry.get(eligible)).toEqual([]);
});
