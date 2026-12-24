import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { vi } from "vite-plus/test";

const openDatabaseAsync = vi.hoisted(() => vi.fn());
vi.mock("expo-sqlite", () => ({ openDatabaseAsync }));

import * as MobileDatabase from "./mobile-database";

describe("cold startup with a fork database", () => {
  it.effect("keeps saved preferences and the home cache on the v1 to v2 lazy open", () =>
    Effect.gen(function* () {
      const environmentId = EnvironmentId.make("old-local-environment");
      const prefs = '{"theme":"dark","threadListLayout":"compact"}';
      const shell = '{"threads":[{"id":"old-thread"}]}';
      const { DatabaseSync } = yield* Effect.promise(() => import("node:sqlite"));
      const sqlite = new DatabaseSync(":memory:");
      sqlite.exec(`
        PRAGMA user_version = 1;
        CREATE TABLE client_cache (
          environment_id TEXT NOT NULL, kind TEXT NOT NULL, cache_key TEXT NOT NULL,
          schema_version INTEGER NOT NULL, payload TEXT NOT NULL, updated_at INTEGER NOT NULL,
          PRIMARY KEY (environment_id, kind, cache_key)
        ) WITHOUT ROWID;
        CREATE TABLE client_preferences (
          singleton INTEGER PRIMARY KEY NOT NULL CHECK (singleton = 1),
          payload TEXT NOT NULL, updated_at INTEGER NOT NULL
        );
      `);
      sqlite.prepare("INSERT INTO client_preferences VALUES (1, ?, 42)").run(prefs);
      sqlite
        .prepare("INSERT INTO client_cache VALUES (?, 'shell', 'snapshot', 1, ?, 42)")
        .run(environmentId, shell);
      const database = {
        execAsync: async (sql: string) => sqlite.exec(sql),
        getFirstAsync: async (sql: string, ...args: Array<string | number>) =>
          sqlite.prepare(sql).get(...args),
        withExclusiveTransactionAsync: async (run: (transaction: unknown) => Promise<void>) =>
          run(database),
        closeAsync: async () => sqlite.close(),
      };
      openDatabaseAsync.mockResolvedValueOnce(database);
      yield* Effect.gen(function* () {
        const ready = yield* MobileDatabase.MobileDatabase;
        const [preferences, cached] = yield* Effect.all(
          [ready.loadPreferencesJson, ready.loadCache(environmentId, "shell", "snapshot")],
          { concurrency: 2 },
        );
        expect(preferences).toEqual(Option.some({ payload: prefs, updatedAt: 42 }));
        expect(cached).toEqual(Option.some(shell));
        expect(sqlite.prepare("PRAGMA user_version").get()?.user_version).toBe(2);
      }).pipe(Effect.provide(MobileDatabase.layer));
    }),
  );
});
