import { eventDocument, isElementOfAnyWindow } from "../../lib/ownerWindow";

const DIALOG_SELECTOR = '[role="dialog"], [role="alertdialog"]';
const ACTIVE_MODAL_SELECTOR = [
  '[role="dialog"][aria-modal="true"]',
  '[role="alertdialog"]',
  '[data-slot="alert-dialog-popup"]:is([data-open],[data-ending-style])',
  '[data-slot="command-dialog-popup"]:is([data-open],[data-ending-style])',
  '[data-slot="dialog-popup"]:is([data-open],[data-ending-style])',
  '[data-slot="media-dialog-popup"]:is([data-open],[data-ending-style])',
  '[data-slot="sheet-popup"]:is([data-open],[data-ending-style])',
  '[data-slot="sidebar"][data-mobile="true"]:is([data-open],[data-ending-style])',
].join(",");

function isActiveDialog(element: Element): boolean {
  if (!element.isConnected || element.closest('[hidden], [inert], [aria-hidden="true"]')) {
    return false;
  }
  const owner = element.ownerDocument.defaultView;
  if (!owner) return false;
  // Closing animation opacity is not a hidden state; the closing layer still owns its keys.
  for (let ancestor: Element | null = element; ancestor; ancestor = ancestor.parentElement) {
    const { display, visibility } = owner.getComputedStyle(ancestor);
    if (display === "none" || visibility === "hidden" || visibility === "collapse") return false;
  }
  return true;
}

export function isKeyForWrappedDialog(event: KeyboardEvent): boolean {
  const target = isElementOfAnyWindow(event.target) ? event.target.closest(DIALOG_SELECTOR) : null;
  if (target && isActiveDialog(target)) return true;
  return Array.from(eventDocument(event).querySelectorAll(ACTIVE_MODAL_SELECTOR)).some(
    isActiveDialog,
  );
}
