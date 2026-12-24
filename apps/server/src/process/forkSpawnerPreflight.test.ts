import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import * as ChildProcess from "effect/process/ChildProcess";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";
import { vi } from "vite-plus/test";

import * as IsolatedAccess from "./forkIsolatedAccess.ts";
import * as NonBlockingSpawner from "./NonBlockingSpawner.ts";

it.live.skipIf(HostProcess.Platform.defaultValue() !== "linux")(
  "checks at most two paths at once, however many directories hang",
  () =>
    Effect.gen(function* () {
      const allArrived = yield* Deferred.make<void>();
      let arrivals = 0;
      // Each spawn resolves its cwd, then starts its check within microtasks.
      const arrivalPath = Layer.effect(
        Path.Path,
        Effect.map(Path.Path, (path) => ({
          ...path,
          resolve: (...segments: ReadonlyArray<string>) => {
            if (++arrivals === 3) setImmediate(() => Deferred.doneUnsafe(allArrived, Effect.void));
            return path.resolve(...segments);
          },
        })),
      );
      const hung: Array<() => void> = [];
      let releasing = false;
      let running = 0;
      let mostRunning = 0;
      using _failure = vi.spyOn(IsolatedAccess, "failure").mockImplementation(
        () =>
          new Promise((resolve) => {
            mostRunning = Math.max(mostRunning, ++running);
            const fail = () => {
              running--;
              resolve(Object.assign(new Error("ENOENT"), { code: "ENOENT" }));
            };
            if (releasing) fail();
            else hung.push(fail);
          }),
      );
      const spawns = yield* Effect.forEach(
        ["a", "b", "c"],
        (name) =>
          ChildProcessSpawner.ChildProcessSpawner.use((spawner) =>
            spawner.exitCode(ChildProcess.make("true", [], { cwd: `/t3code-hung/${name}` })),
          ).pipe(Effect.flip),
        { concurrency: "unbounded" },
      ).pipe(
        Effect.provide(
          NonBlockingSpawner.layer.pipe(
            Layer.provide(arrivalPath),
            Layer.provide(NodeServices.layer),
          ),
        ),
        Effect.forkChild,
      );
      yield* Deferred.await(allArrived);
      expect(mostRunning).toBe(2);
      releasing = true;
      for (const fail of hung.splice(0)) fail();
      yield* Fiber.join(spawns);
      expect(mostRunning).toBe(2);
    }),
);
