import type { LaunchEditorInput } from "@t3tools/contracts";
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
export function allowsNativePdfViewer(isDesktopShell: boolean, desktopNativeViewer: boolean) {
  return !isDesktopShell || desktopNativeViewer;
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

/** The URL a PDF viewer should load, and whether the reader chose Chromium's viewer on desktop. */
export function usePdfViewerSource(src: string): readonly [string, boolean] {
  const [desktopNativeViewer] = useDesktopNativePdfViewer();
  const [shown, setShown] = useState<PdfViewerSource>({ native: desktopNativeViewer, src });
  const next = nextPdfViewerSource(shown, desktopNativeViewer, src);
  if (next !== shown) setShown(next);
  return [next.src, desktopNativeViewer];
}

/**
 * Preview opens on the machine running the environment's server, so the button is offered only in
 * the desktop app talking to its own server. A browser reaching a server through a localhost
 * forward also looks local, yet the server may be another Mac.
 */
export function canOpenInPreviewApp(input: {
  readonly isDesktopShell: boolean;
  readonly isClientHost: boolean;
  readonly canOperateHost: boolean;
  readonly hostOs: string | undefined;
}): boolean {
  const { isDesktopShell, isClientHost, canOperateHost, hostOs } = input;
  return isDesktopShell && isClientHost && canOperateHost && hostOs === "darwin";
}

/**
 * Opens a file in macOS Preview on the environment's host. `open` takes the path as one argument
 * with no shell, and the empty position keeps a path ending in `:<digits>` literal.
 */
export function previewAppLaunchInput(absolutePath: string): LaunchEditorInput {
  return {
    cwd: absolutePath,
    editor: "custom",
    customEditor: { name: "Preview", command: "open", args: ["-a", "Preview", "{path}"] },
    position: {},
  };
}
