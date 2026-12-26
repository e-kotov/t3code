import {
  AuthDiagnosticsReadScope,
  AuthOrchestrationReadScope,
  type AuthSessionState,
} from "@t3tools/contracts/auth";
import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { WrappedHistory } from "@t3tools/contracts/wrapped";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Atom from "effect/reactivity/Atom";
import * as AtomRegistry from "effect/reactivity/AtomRegistry";
import { describe, expect, it } from "vite-plus/test";

import type { EnvironmentPresentation } from "../connection/presentation.ts";
import {
  createWrappedViewAtom,
  wrappedPlaybackReport,
  type WrappedAtomOptions,
} from "./wrapped.ts";

const id = EnvironmentId.make("wrapped-fixture");
const history: WrappedHistory = {
  threads: ["test-thread"],
  models: [],
  prompts: [{ t: 0, at: Date.parse("2026-12-01"), f: "codex" }],
  settled: [],
  turns: [],
  tasks: [],
};

const presentation = (phase: EnvironmentPresentation["connection"]["phase"], supported = true) =>
  ({
    entry: { target: { label: "Fixture" } },
    connection: { phase },
    serverConfig: {
      environment: { capabilities: { wrappedHistory: supported }, platform: { machine: "server" } },
    },
  }) as unknown as EnvironmentPresentation;

const session = (permissions: AuthSessionState["permissions"]) =>
  ({ authenticated: true, permissions }) as AuthSessionState;

describe("Wrapped privacy", () => {
  it("only reads after current authorization and discards a snapshot on a denied or disconnected session", () => {
    const registry = AtomRegistry.make();
    try {
      const presentations = Atom.make<ReadonlyMap<EnvironmentId, EnvironmentPresentation>>(
        new Map([[id, presentation("connected")]]),
      );
      const sessionState = Atom.make<AsyncResult.AsyncResult<AuthSessionState, Error>>(
        AsyncResult.initial(),
      );
      const historyState = Atom.make<AsyncResult.AsyncResult<WrappedHistory, Error>>(
        AsyncResult.success(history, { timestamp: 100 }),
      );
      // Refreshing the query re-reads the backing state, rather than resetting a writable atom.
      const historyQuery = Atom.make((get) => get(historyState));
      const revision = Atom.make("1:0:0");
      let calls = 0;
      const view = createWrappedViewAtom({
        presentationsAtom: presentations,
        sessionStateAtom: () => sessionState,
        historyRevisionAtom: () => revision,
        server: {
          wrappedHistory: () => {
            calls += 1;
            return historyQuery;
          },
          wrappedUsageSummary: () => {
            throw new Error("no spend comparison");
          },
          configValueAtom: () => Atom.make(null),
        },
      } as unknown as WrappedAtomOptions)("UTC");
      const read = () => registry.get(view);
      expect(read().environments[0]?.status).toBe("loading");
      expect(read().isLoading).toBe(true);
      expect(calls).toBe(0);
      for (const scopes of [[AuthDiagnosticsReadScope], [AuthOrchestrationReadScope]]) {
        registry.set(sessionState, AsyncResult.success(session(scopes)));
        expect(read().environments[0]?.status).toBe("denied");
        expect(read().isLoading).toBe(false);
        expect(read().report).toBeNull();
      }
      expect(calls).toBe(0);
      registry.set(
        sessionState,
        AsyncResult.success(session([AuthDiagnosticsReadScope, AuthOrchestrationReadScope])),
      );
      registry.set(presentations, new Map([[id, presentation("connected", false)]]));
      expect(read().environments[0]?.status).toBe("outdated");
      expect(read().isLoading).toBe(false);
      expect(calls).toBe(0);
      registry.set(presentations, new Map([[id, presentation("connected")]]));
      registry.set(historyState, AsyncResult.success(history, { waiting: true }));
      expect(read().report).toBeNull();
      registry.set(historyState, AsyncResult.success(history, { timestamp: 100 }));
      const first = read();
      expect(first.isLoading).toBe(false);
      expect(first.report?.prompts).toBe(1);
      if (!first.report) throw new Error("expected authorized report");
      const playing = first.storyKey;
      expect(wrappedPlaybackReport(playing, first)).toBe(first.report);
      registry.set(revision, "1:1:42");
      expect(read().isLoading).toBe(true);
      expect(read().report).toBeNull();
      expect(wrappedPlaybackReport(playing, read())).toBeNull();
      registry.set(
        historyState,
        AsyncResult.success(
          { threads: [], models: [], prompts: [], settled: [], turns: [], tasks: [] },
          {
            timestamp: 200,
          },
        ),
      );
      expect(read().report?.prompts).toBe(0);
      registry.set(presentations, new Map([[id, presentation("offline")]]));
      expect(read().report).toBeNull();
      expect(wrappedPlaybackReport(playing, read())).toBeNull();
      registry.set(presentations, new Map([[id, presentation("connected")]]));
      registry.set(sessionState, AsyncResult.success(session([AuthDiagnosticsReadScope])));
      expect(read().report).toBeNull();
      expect(wrappedPlaybackReport(playing, read())).toBeNull();
      registry.set(presentations, new Map());
      expect(read().report).toBeNull();
    } finally {
      registry.dispose();
    }
  });
});
