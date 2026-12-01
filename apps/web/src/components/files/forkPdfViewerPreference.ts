import type { LaunchEditorInput } from "@t3tools/contracts";
import * as Schema from "effect/Schema";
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
