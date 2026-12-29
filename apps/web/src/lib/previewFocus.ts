import { isHTMLElementOfAnyWindow } from "./ownerWindow";

export const FILE_PREVIEW_DIALOG_ID = "file-preview-dialog";

/** `doc` is the window to ask about: each thread pop-out has its own focus. */
export function isPreviewFocused(doc: Document = document): boolean {
  // The file dialog is modal: keys pressed in a menu over it are not for the chat behind it either.
  // Looked up by id because this runs on key presses, where a selector would walk the whole thread.
  if (doc.getElementById(FILE_PREVIEW_DIALOG_ID)) return true;
  const activeElement = doc.activeElement;
  if (!isHTMLElementOfAnyWindow(activeElement)) return false;
  if (!activeElement.isConnected) return false;
  if (activeElement.tagName.toLowerCase() === "webview") return true;
  // Page overlays of a sheet-hosted browser render outside the panel, above its webview.
  if (activeElement.closest("[data-browser-surface-overlay]")) return true;
  // A side chat shares the preview's right panel but is a chat, not the preview.
  return (
    activeElement.closest("[data-preview-panel-mode]") !== null &&
    activeElement.closest("[data-side-chat-pane]") === null
  );
}

/** Narrower than isPreviewFocused, whose panel also hosts PR, diff, files and other surfaces. */
export function isBrowserSurfaceFocused(doc: Document = document): boolean {
  const activeElement = doc.activeElement;
  if (!isHTMLElementOfAnyWindow(activeElement) || !activeElement.isConnected) return false;
  if (
    doc.getElementById(FILE_PREVIEW_DIALOG_ID) ||
    activeElement.closest("[data-side-chat-pane]")
  ) {
    return false;
  }
  const isAvailable = (element: Element) =>
    element.closest('[inert], [hidden], [data-workspace-unavailable="true"]') === null &&
    Array.from(element.getClientRects()).some((rect) => rect.width > 0 && rect.height > 0) &&
    doc.defaultView?.getComputedStyle(element).visibility === "visible";
  if (!isAvailable(activeElement)) return false;
  const dialog = activeElement.closest('[role="dialog"], [role="alertdialog"]');
  // Hosted webviews and sheet overlays can sit outside their browser panel, but they must
  // correspond to a visible slot in this document, not another thread or retained hidden tab.
  const overlay = activeElement.closest("[data-browser-surface-overlay]");
  const webviewTab =
    activeElement.tagName.toLowerCase() === "webview"
      ? activeElement.getAttribute("data-preview-tab")
      : null;
  if (overlay !== null || activeElement.tagName.toLowerCase() === "webview") {
    const tabId = overlay?.getAttribute("data-browser-surface-overlay") ?? webviewTab;
    if (!tabId || (overlay && !isAvailable(overlay))) return false;
    if (
      !overlay &&
      activeElement.closest("[data-preview-viewport]")?.getAttribute("data-preview-viewport") !==
        tabId
    ) {
      return false;
    }
    const slot = doc.querySelector(
      `[data-browser-surface-slot="${CSS.escape(tabId)}"][data-browser-surface-visible]`,
    );
    return slot !== null && isAvailable(slot) && (dialog === null || dialog.contains(slot));
  }
  const panel = activeElement.closest("[data-preview-panel-mode]");
  if (!panel || !isAvailable(panel)) return false;
  const surfaceContent = activeElement.closest("[data-right-panel-surface-content]");
  return Array.from(panel.querySelectorAll("[data-preview-view]")).some(
    (browser) =>
      isAvailable(browser) &&
      (surfaceContent === null || browser.contains(activeElement)) &&
      (dialog === null || dialog.contains(browser)),
  );
}

export function isPanelFindAvailable(): boolean {
  if (isBrowserSurfaceFocused()) return true;
  const panel = document.activeElement?.closest("[data-preview-panel-mode]");
  if (!panel) return false;
  return Array.from(panel.querySelectorAll("[data-panel-find-responder]")).some(
    (responder) => responder.getClientRects().length > 0,
  );
}
