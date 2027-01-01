import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Effect from "effect/Effect";
import type * as FileSystem from "effect/FileSystem";

/**
 * Gives the temporary desktop settings file the mode of the file it replaces (owner-only when
 * new), as `writeFileStringAtomically` does for client and server settings. Without it each save
 * resets desktop-settings.json to the umask default, undoing a deliberate owner-only mode.
 */
export const keepDesktopSettingsMode = Effect.fnUntraced(function* (
  fileSystem: FileSystem.FileSystem,
  tempPath: string,
  targetPath: string,
) {
  if ((yield* HostProcess.Platform) === "win32") return;
  const mode = yield* fileSystem.stat(targetPath).pipe(
    Effect.map((info) => info.mode & 0o777),
    Effect.catchIf(
      (error) => error.reason._tag === "NotFound",
      () => Effect.succeed(0o600),
    ),
  );
  yield* fileSystem.chmod(tempPath, mode);
});
