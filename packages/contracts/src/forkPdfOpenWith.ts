import * as Schema from "effect/Schema";

/**
 * Opening a PDF in a Mac app of the reader's choice. The desktop app lists the apps macOS offers
 * for PDFs and launches one itself, because for a remote environment the server is another
 * machine. A remote PDF opens as a local copy the renderer fetched; a PDF on this Mac opens in
 * place, so notes made in the app stay with the file. Copies the reader changed are kept until
 * they delete them.
 */

/** Remote copies above this size are refused; the bytes cross IPC in one message. */
export const PDF_OPEN_WITH_MAX_BYTES = 256 * 1024 * 1024;

export const PdfReaderApp = Schema.Struct({
  path: Schema.String,
  name: Schema.String,
  /** A data URL of the app's icon, or null when macOS gave none. */
  icon: Schema.NullOr(Schema.String),
});
export type PdfReaderApp = typeof PdfReaderApp.Type;

export const PdfReaderApps = Schema.Struct({
  /** The app macOS opens PDFs with; it is always in `apps` when macOS names one. */
  defaultPath: Schema.NullOr(Schema.String),
  apps: Schema.Array(PdfReaderApp),
});
export type PdfReaderApps = typeof PdfReaderApps.Type;

const AppPath = Schema.NullOr(Schema.String.check(Schema.isNonEmpty()));

export const PdfOpenWithInput = Schema.Union([
  /** A PDF on this Mac, in the environment the desktop app hosts. */
  Schema.TaggedStruct("local", {
    environmentId: Schema.String,
    path: Schema.String,
    /** Null opens the system default app. */
    appPath: AppPath,
  }),
  /** A PDF from another machine, opened as a temporary copy. */
  Schema.TaggedStruct("copy", {
    environmentId: Schema.String,
    path: Schema.String,
    bytes: Schema.Uint8Array,
    appPath: AppPath,
  }),
]);
export type PdfOpenWithInput = typeof PdfOpenWithInput.Type;

export interface ForkPdfOpenWithBridge {
  readonly listApps: () => Promise<PdfReaderApps>;
  readonly open: (input: PdfOpenWithInput) => Promise<void>;
  /** Shows the folder of remote PDF copies in Finder. */
  readonly showCopies: () => Promise<void>;
}
