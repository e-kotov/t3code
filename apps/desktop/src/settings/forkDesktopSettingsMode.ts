import * as Effect from "effect/Effect";
import type * as FileSystem from "effect/FileSystem";
import type * as PlatformError from "effect/PlatformError";

/**
 * Gives the temporary desktop settings file the mode of the file it replaces (owner-only when
 * new), as `writeFileStringAtomically` does for client and server settings. Without it each save
 * resets desktop-settings.json to the umask default, undoing a deliberate owner-only mode.
 */
export const keepDesktopSettingsMode = (
  fileSystem: FileSystem.FileSystem,
  tempPath: string,
  targetPath: string,
): Effect.Effect<void, PlatformError.PlatformError> =>
  process.platform === "win32"
    ? Effect.void
    : fileSystem.stat(targetPath).pipe(
        Effect.map((info) => info.mode & 0o777),
        Effect.catchIf(
          (error) => error.reason._tag === "NotFound",
          () => Effect.succeed(0o600),
        ),
        Effect.flatMap((mode) => fileSystem.chmod(tempPath, mode)),
      );
