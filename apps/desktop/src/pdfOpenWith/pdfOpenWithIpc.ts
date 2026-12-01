import { PdfOpenWithInput, PdfReaderApps } from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as Electron from "electron";
import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";

import * as DesktopEnvironment from "../app/DesktopEnvironment.ts";
import * as DesktopIpc from "../ipc/DesktopIpc.ts";
import { getHostEnvironmentId } from "../ipc/methods/localEnvironment.ts";
import { discoverPdfApps, openWithApp } from "./pdfApps.ts";
import { placePdfCopy, sweepPdfCopies } from "./pdfCopies.ts";
import * as Channels from "./pdfOpenWithChannels.ts";
import { decidePdfOpenWith } from "./pdfOpenWithPolicy.ts";

class PdfOpenWithError extends Schema.TaggedError<PdfOpenWithError>()("PdfOpenWithError", {
  message: Schema.String,
  cause: Schema.optional(Schema.Defect()),
}) {}

// Apps change rarely; a minute spares the menu a script run on every open.
const APP_LIST_TTL_MS = 60_000;

/** Registers the methods on macOS; copies are swept at start and again when the app quits. */
export const installPdfOpenWith = Effect.fn("desktop.ipc.pdfOpenWith.install")(function* () {
  const environment = yield* DesktopEnvironment.DesktopEnvironment;
  if (environment.platform !== "darwin") return;
  const ipc = yield* DesktopIpc.DesktopIpc;
  const root = NodePath.join(Electron.app.getPath("temp"), "t3code-pdf-copies");
  const sweep = () => sweepPdfCopies({ root, now: new Date() }).catch(() => undefined);
  void sweep();
  yield* Effect.addFinalizer(() => Effect.promise(sweep));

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

  let cached: { readonly at: number; readonly apps: Promise<PdfReaderApps> } | null = null;
  const listApps = (fresh: boolean): Promise<PdfReaderApps> => {
    if (!fresh && cached !== null && Date.now() - cached.at < APP_LIST_TTL_MS) return cached.apps;
    const apps = discoverPdfApps({
      workDirectory: NodePath.join(root, ".discovery"),
      home: environment.homeDirectory,
    }).then(async (found) => ({
      defaultPath: found.defaultPath,
      apps: await Promise.all(
        found.apps.map(async (app) => ({ ...app, icon: await iconOf(app.path) })),
      ),
    }));
    // A failed run is not cached, so the next menu open asks macOS again.
    void apps.catch(() => {
      if (cached?.apps === apps) cached = null;
    });
    cached = { at: Date.now(), apps };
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
        const hostEnvironmentId = yield* getHostEnvironmentId.handler(undefined);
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
                    now: new Date(),
                  }),
                catch: (cause) =>
                  new PdfOpenWithError({ message: "The copy could not be saved.", cause }),
              });
        if (input._tag === "local") {
          const present = yield* Effect.promise(() =>
            NodeFSP.stat(file).then(
              (stat) => stat.isFile(),
              () => false,
            ),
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
});
