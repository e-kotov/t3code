import { PdfOpenWithInput, PdfReaderApps } from "@t3tools/contracts/fork/forkPdfOpenWith";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Schema from "effect/Schema";
import * as Electron from "electron";

import * as DesktopEnvironment from "../app/DesktopEnvironment.ts";
import * as DesktopIpc from "../ipc/DesktopIpc.ts";
import { getHostEnvironmentId } from "../ipc/methods/localEnvironment.ts";
import { discoverPdfApps, openWithApp } from "./pdfApps.ts";
import { placePdfCopy } from "./pdfCopies.ts";
import * as Channels from "./pdfOpenWithChannels.ts";
import { decidePdfOpenWith } from "./pdfOpenWithPolicy.ts";

class PdfOpenWithError extends Schema.TaggedError<PdfOpenWithError>()("PdfOpenWithError", {
  message: Schema.String,
  cause: Schema.optional(Schema.Defect()),
}) {}

/**
 * Registers the methods on macOS. Copies live in the app's data folder, which macOS does not purge
 * as it does temporary files, and stay until the reader deletes them from Settings' folder.
 */
export const installPdfOpenWith = Effect.fn("desktop.ipc.pdfOpenWith.install")(function* () {
  const environment = yield* DesktopEnvironment.DesktopEnvironment;
  if (environment.platform !== "darwin") return;
  const ipc = yield* DesktopIpc.DesktopIpc;
  const fileSystem = yield* FileSystem.FileSystem;
  const root = environment.path.join(Electron.app.getPath("userData"), "PDF copies");

  const icons = new Map<string, string | null>();
  const iconOf = async (path: string) => {
    if (!icons.has(path)) {
      const icon = await Electron.app.getFileIcon(path, { size: "normal" }).then(
        (image) => (image.isEmpty() ? null : image.toDataURL()),
        () => null,
      );
      icons.set(path, icon);
    }
    return icons.get(path) ?? null;
  };

  // Asked once; an app the renderer names that the list lacks makes the open ask again.
  let cached: Promise<PdfReaderApps> | null = null;
  const listApps = (fresh: boolean): Promise<PdfReaderApps> => {
    if (!fresh && cached !== null) return cached;
    const apps = discoverPdfApps({
      workDirectory: environment.path.join(Electron.app.getPath("temp"), "t3code-pdf-discovery"),
      home: environment.homeDirectory,
    }).then(async (found) => ({
      defaultPath: found.defaultPath,
      apps: await Promise.all(
        found.apps.map(async (app) => ({ ...app, icon: await iconOf(app.path) })),
      ),
    }));
    // A failed run is not cached, so the next menu open asks macOS again.
    void apps.catch(() => {
      if (cached === apps) cached = null;
    });
    cached = apps;
    return apps;
  };

  yield* ipc.handle(
    DesktopIpc.makeIpcMethod({
      channel: Channels.PDF_OPEN_WITH_LIST_APPS_CHANNEL,
      payload: Schema.Void,
      result: PdfReaderApps,
      handler: () =>
        Effect.tryPromise({
          try: () => listApps(false),
          catch: (cause) =>
            new PdfOpenWithError({ message: "macOS did not list its PDF apps.", cause }),
        }),
    }),
  );

  yield* ipc.handle(
    DesktopIpc.makeIpcMethod({
      channel: Channels.PDF_OPEN_WITH_OPEN_CHANNEL,
      payload: PdfOpenWithInput,
      result: Schema.Void,
      handler: Effect.fn("desktop.ipc.pdfOpenWith.open")(function* (input) {
        const host = yield* getHostEnvironmentId.handler(undefined);
        const hostEnvironmentId = typeof host === "string" ? host : null;
        // An app installed since the last list is found by asking macOS again.
        const appPathsFrom = (fresh: boolean) =>
          Effect.promise(() =>
            listApps(fresh).then(
              (found) => found.apps.map((app) => app.path),
              (): string[] => [],
            ),
          );
        let appPaths = input.appPath === null ? [] : yield* appPathsFrom(false);
        if (input.appPath !== null && !appPaths.includes(input.appPath)) {
          appPaths = yield* appPathsFrom(true);
        }
        const decision = decidePdfOpenWith(input, { hostEnvironmentId, appPaths });
        if (decision._tag === "Refused") {
          return yield* new PdfOpenWithError({ message: decision.message });
        }
        const file =
          input._tag === "local"
            ? input.path
            : yield* Effect.tryPromise({
                try: () =>
                  placePdfCopy({
                    root,
                    environmentId: input.environmentId,
                    path: input.path,
                    bytes: input.bytes,
                  }),
                catch: (cause) =>
                  new PdfOpenWithError({ message: "The copy could not be saved.", cause }),
              });
        if (input._tag === "local") {
          const present = yield* fileSystem.stat(file).pipe(
            Effect.map((info) => info.type === "File"),
            Effect.orElseSucceed(() => false),
          );
          if (!present) return yield* new PdfOpenWithError({ message: "The PDF is gone." });
        }
        yield* Effect.tryPromise({
          try: () => openWithApp(file, input.appPath),
          catch: (cause) => new PdfOpenWithError({ message: "The app did not open.", cause }),
        });
      }),
    }),
  );

  yield* ipc.handle(
    DesktopIpc.makeIpcMethod({
      channel: Channels.PDF_OPEN_WITH_SHOW_COPIES_CHANNEL,
      payload: Schema.Void,
      result: Schema.Void,
      handler: () =>
        fileSystem.makeDirectory(root, { recursive: true }).pipe(
          Effect.mapError(
            (cause) =>
              new PdfOpenWithError({ message: "The copies folder could not be made.", cause }),
          ),
          Effect.andThen(Effect.promise(() => Electron.shell.openPath(root))),
          Effect.flatMap((failure) =>
            failure === ""
              ? Effect.void
              : Effect.fail(new PdfOpenWithError({ message: "Finder did not open the folder." })),
          ),
        ),
    }),
  );
});
