import type { ForkPdfOpenWithBridge, PdfReaderApp, PdfReaderApps } from "@t3tools/contracts";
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

/** The chosen app while it is installed, else the system default, else the first listed. */
export function choosePdfApp(apps: PdfReaderApps, preferred: string | null): PdfReaderApp | null {
  return (
    apps.apps.find((app) => app.path === preferred) ??
    apps.apps.find((app) => app.path === apps.defaultPath) ??
    apps.apps[0] ??
    null
  );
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
