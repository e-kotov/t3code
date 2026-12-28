import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { orchestratorIdleModePatch } from "@t3tools/shared/threadCachePolicy";
import { assert, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Stream from "effect/Stream";
import * as ServerSecretStore from "../auth/ServerSecretStore.ts";
import * as ServerConfig from "../config.ts";
import * as SqlitePersistence from "../persistence/Sqlite.ts";
import * as ManagedPolicy from "../policy/ManagedPolicy.ts";
import * as ServerSettings from "../serverSettings.ts";

const layer = ServerSettings.layer.pipe(
  Layer.provide(ServerSecretStore.layer),
  Layer.provide(ManagedPolicy.layerTest()),
  Layer.provide(SqlitePersistence.layerMemory),
  Layer.provideMerge(ServerConfig.layerTest(process.cwd(), { prefix: "t3-idle-cutoffs-test-" })),
);

it.layer(Layer.mergeAll(NodeServices.layer, NodeCrypto.layer))("idle cutoff saves", (it) => {
  it.effect.each(["off", "default"] as const)(
    "rejects a stale Orchestrator number edit after switching to %s",
    (mode) =>
      Effect.gen(function* () {
        const settings = yield* ServerSettings.ServerSettingsService;
        const { settingsPath } = yield* ServerConfig.ServerConfig;
        const fs = yield* FileSystem.FileSystem;
        const edit = { machineIdlePolicy: { antigravityOrchestrator: { idleMinutes: 45 } } };
        yield* settings.updateSettings({ machineIdlePolicy: { mode: "compact" } });
        yield* settings.updateSettings(orchestratorIdleModePatch("custom"));
        const edited = yield* settings.updateSettings(edit);
        assert.deepEqual(edited.machineIdlePolicy?.antigravityOrchestrator, {
          idleMinutes: 45,
          minContextTokens: 200_000,
        });
        const authoritative = yield* settings.updateSettings(orchestratorIdleModePatch(mode));
        const before = yield* fs.readFileString(settingsPath);
        const changes = yield* settings.subscribeChanges;

        const rejected = yield* settings.updateSettings(edit).pipe(Effect.flip);
        assert.isTrue(rejected.staleIdleCutoffs);
        assert.equal(yield* fs.readFileString(settingsPath), before);
        const refresh = Option.getOrThrow(yield* Stream.runHead(changes));
        assert.deepEqual(refresh.machineIdlePolicy, authoritative.machineIdlePolicy);
        assert.equal(
          refresh.machineIdlePolicy?.antigravityOrchestrator,
          mode === "off" ? "off" : undefined,
        );

        const custom = yield* settings.updateSettings(orchestratorIdleModePatch("custom"));
        assert.deepEqual(
          custom.machineIdlePolicy?.antigravityOrchestrator,
          custom.machineIdlePolicy?.antigravity,
        );
      }).pipe(Effect.provide(layer)),
  );
});
