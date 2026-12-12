// oxlint-disable effecttsgo/node-builtin-import -- Node's recursive rm can retry concurrent writes from the SDK's cache.
import * as NodeFSP from "node:fs/promises";
import * as Effect from "effect/Effect";
import type * as FileSystem from "effect/FileSystem";

export const makeCursorFixtureHome = Effect.fn("makeCursorFixtureHome")(function* (
  fileSystem: FileSystem.FileSystem,
  prefix: string,
) {
  // Close the agent first through the enclosing scope's later finalizers. A queued
  // SDK walk-cache write can still overlap deletion, so allow five bounded retries.
  return yield* Effect.acquireRelease(fileSystem.makeTempDirectory({ prefix }), (home) =>
    Effect.promise(() =>
      NodeFSP.rm(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 20 }),
    ),
  );
});
