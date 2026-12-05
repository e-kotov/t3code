import * as Schema from "effect/Schema";
import { useState } from "react";
import { useLocalStorage } from "~/hooks/useLocalStorage";

const DESKTOP_NATIVE_PDF_VIEWER_KEY = "t3code:fork:desktop-native-pdf-viewer";

/**
 * Desktop opt-in for Chromium's own PDF viewer. Electron ships it, and it draws pages much faster
 * than pdf.js, but the in-app viewer stays the default for its Find box, its place across agent
 * rewrites and its links into the browser panel.
 */
export function useDesktopNativePdfViewer() {
  return useLocalStorage(DESKTOP_NATIVE_PDF_VIEWER_KEY, false, Schema.Boolean);
}

/** Browsers may use their own viewer; the desktop shell only when the reader chose it. */
export function allowsNativePdfViewer(
  isDesktopShell: boolean,
  desktopNativeViewer: boolean,
  isLocalFile = true,
) {
  // Remote browser previews use pdf.js for the transfer limit and explicit large-file opt-in.
  return isDesktopShell ? desktopNativeViewer : isLocalFile;
}

export function useAllowsNativePdfViewer(isDesktopShell: boolean, isLocalFile: boolean) {
  const [desktopNativeViewer] = useDesktopNativePdfViewer();
  return allowsNativePdfViewer(isDesktopShell, desktopNativeViewer, isLocalFile);
}

interface PdfViewerSource {
  readonly native: boolean;
  readonly src: string;
}

/**
 * A revision keeps its first signed URL so renewals do not reload it. Switching viewers loads the
 * file anew, when that first grant may have expired, so a switch takes the current URL.
 */
export function nextPdfViewerSource(
  shown: PdfViewerSource,
  native: boolean,
  src: string,
): PdfViewerSource {
  return shown.native === native ? shown : { native, src };
}

export function usePdfViewerSource(src: string, native: boolean): string {
  const [shown, setShown] = useState<PdfViewerSource>({ native, src });
  const next = nextPdfViewerSource(shown, native, src);
  if (next !== shown) setShown(next);
  return next.src;
}
