import type {
  ForkPdfOpenWithBridge,
  PdfReaderApp,
  PdfReaderApps,
} from "@t3tools/contracts/fork/forkPdfOpenWith";
import * as Schema from "effect/Schema";
import { useEffect, useState } from "react";
import { useLocalStorage } from "~/hooks/useLocalStorage";

const PDF_APP_KEY = "t3code:fork:pdf-app";
const StoredPdfApp = Schema.NullOr(Schema.String);

/** The Mac app PDFs open in from T3, by bundle path; null follows the system default. */
export function usePdfAppPreference() {
  return useLocalStorage(PDF_APP_KEY, null, StoredPdfApp);
}

export function pdfOpenWithBridge(): ForkPdfOpenWithBridge | null {
  return typeof window === "undefined" ? null : (window.desktopBridge?.forkPdfOpenWith ?? null);
}

export interface ResolvedPdfApp {
  /** The app to name and show, if known. */
  readonly app: PdfReaderApp | null;
  /** The app to launch; null lets macOS pick its default at launch. */
  readonly launchPath: string | null;
}

/**
 * The reader's app while it is installed. Otherwise the system default, which macOS resolves when
 * it opens the file, so a default T3 could not list still opens the right app.
 */
export function resolvePdfApp(
  apps: PdfReaderApps | null,
  preferred: string | null,
): ResolvedPdfApp {
  const chosen = preferred === null ? undefined : apps?.apps.find((app) => app.path === preferred);
  if (chosen !== undefined) return { app: chosen, launchPath: chosen.path };
  const systemDefault = apps?.apps.find((app) => app.path === apps.defaultPath) ?? null;
  return { app: systemDefault, launchPath: null };
}

/**
 * Reads a response up to `limit` bytes. A larger file is refused as soon as its size is known,
 * from its header or while streaming, so it never fills the page's memory. Null means too large.
 */
export async function readLimitedBytes(
  response: Response,
  limit: number,
): Promise<Uint8Array | null> {
  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > limit) {
    await response.body?.cancel();
    return null;
  }
  if (response.body === null) return new Uint8Array();
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

const NO_APPS: PdfReaderApps = { defaultPath: null, apps: [] };

/** One list for every PDF header; a failed answer leaves only the default-app action. */
let listed: Promise<PdfReaderApps> | null = null;

function readPdfApps(bridge: ForkPdfOpenWithBridge): Promise<PdfReaderApps> {
  if (listed === null) {
    listed = bridge.listApps().catch(() => {
      listed = null;
      return NO_APPS;
    });
  }
  return listed;
}

export function usePdfReaderApps(bridge: ForkPdfOpenWithBridge | null): PdfReaderApps | null {
  const [apps, setApps] = useState<PdfReaderApps | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- reads the installed apps once from the desktop app
  useEffect(() => {
    if (bridge === null) return;
    let active = true;
    void readPdfApps(bridge).then((value) => {
      if (active) setApps(value);
    });
    return () => {
      active = false;
    };
  }, [bridge]);
  return bridge === null ? null : apps;
}

/** Electron wraps a main-process failure as "Error invoking remote method '…': Tag: message". */
export function pdfOpenFailureMessage(cause: unknown): string | null {
  const text = cause instanceof Error ? cause.message : null;
  if (text === null) return null;
  const match = /^Error invoking remote method '[^']*': (?:\w+: )?([\s\S]+)$/.exec(text);
  return (match?.[1] ?? text).trim() || null;
}
