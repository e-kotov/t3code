import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, describe, it } from "@effect/vitest";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";

import * as DesktopConfig from "../app/DesktopConfig.ts";
import * as DesktopEnvironment from "../app/DesktopEnvironment.ts";
import * as DesktopAppSettings from "./DesktopAppSettings.ts";

const withSettings = <A, E>(
  effect: Effect.Effect<
    A,
    E,
    | DesktopAppSettings.DesktopAppSettings
    | DesktopEnvironment.DesktopEnvironment
    | FileSystem.FileSystem
  >,
) =>
  Effect.gen(function* () {
    const fileSystem = yield* FileSystem.FileSystem;
    const baseDir = yield* fileSystem.makeTempDirectoryScoped({
      prefix: "t3-desktop-settings-mode-test-",
    });
    const base = Layer.mergeAll(NodeServices.layer, NodeCrypto.layer);
    const environment = DesktopEnvironment.layer({
      dirname: "/repo/apps/desktop/src",
      homeDirectory: baseDir,
      platform: "darwin",
      processArch: "x64",
      appVersion: "0.0.17",
      appPath: "/repo",
      isPackaged: true,
      resourcesPath: "/missing/resources",
      runningUnderArm64Translation: false,
    }).pipe(Layer.provide(Layer.mergeAll(base, DesktopConfig.layerTest({ T3CODE_HOME: baseDir }))));
    return yield* effect.pipe(
      Effect.provide(
        DesktopAppSettings.layer.pipe(Layer.provideMerge(environment), Layer.provideMerge(base)),
      ),
    );
  }).pipe(Effect.provide(Layer.mergeAll(NodeServices.layer, NodeCrypto.layer)), Effect.scoped);

const fileMode = (path: string) =>
  Effect.gen(function* () {
    const fileSystem = yield* FileSystem.FileSystem;
    return (yield* fileSystem.stat(path)).mode & 0o777;
  });

describe.skipIf(HostProcess.Platform.defaultValue() === "win32")(
  "fork desktop settings file mode",
  () => {
    it.effect("keeps a replaced settings file's mode across saves", () =>
      withSettings(
        Effect.gen(function* () {
          const environment = yield* DesktopEnvironment.DesktopEnvironment;
          const fileSystem = yield* FileSystem.FileSystem;
          const settings = yield* DesktopAppSettings.DesktopAppSettings;
          yield* fileSystem.makeDirectory(environment.stateDir, { recursive: true });
          yield* fileSystem.writeFileString(environment.desktopSettingsPath, "{}\n");
          yield* fileSystem.chmod(environment.desktopSettingsPath, 0o640);
          yield* settings.load;

          yield* settings.setServerExposureMode("network-accessible");
          assert.strictEqual(yield* fileMode(environment.desktopSettingsPath), 0o640);
          assert.strictEqual((yield* settings.load).serverExposureMode, "network-accessible");
        }),
      ),
    );

    it.effect("creates a missing settings file owner-only", () =>
      withSettings(
        Effect.gen(function* () {
          const environment = yield* DesktopEnvironment.DesktopEnvironment;
          const settings = yield* DesktopAppSettings.DesktopAppSettings;
          yield* settings.load;

          yield* settings.setServerExposureMode("network-accessible");
          assert.strictEqual(yield* fileMode(environment.desktopSettingsPath), 0o600);
        }),
      ),
    );
  },
);
