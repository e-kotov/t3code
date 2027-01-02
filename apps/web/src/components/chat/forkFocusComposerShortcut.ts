import type { ComposerHandleRef } from "../../composerHandleContext";
import { isUseSelectionForFindShortcut, type ShortcutMatchContext } from "../../keybindings";
import { eventDocument, isElementOfAnyWindow } from "../../lib/ownerWindow";
import { ESCAPE_LAYER_SELECTOR } from "./composerFocusRedirect";

/** A direct focus request is not typing, sending, or permission to steal a native surface's key. */
export function focusComposerFromShortcut(
  event: KeyboardEvent,
  input: {
    readonly enabled: boolean;
    readonly composerElement?: HTMLElement | null;
    readonly composerRef: ComposerHandleRef;
    readonly getShortcutContext: (target: EventTarget | null) => ShortcutMatchContext & {
      readonly modelPickerOpen: boolean;
    };
  },
): boolean {
  const doc = eventDocument(event);
  const context = input.getShortcutContext(event.target);
  const composer = input.composerRef.current;
  const editor = input.composerElement?.querySelector<HTMLElement>(
    '[data-testid="composer-editor"]',
  );
  if (
    !input.enabled ||
    !composer ||
    !editor ||
    editor.ownerDocument !== doc ||
    !editor.isConnected ||
    editor.getClientRects().length === 0 ||
    editor.closest(
      '[inert], [hidden], [data-base-ui-inert], [data-chat-column-maximized-away="true"]',
    ) ||
    editor.getAttribute("contenteditable") !== "true" ||
    editor.getAttribute("aria-readonly") === "true" ||
    event.defaultPrevented ||
    event.isComposing ||
    event.keyCode === 229 ||
    doc.fullscreenElement ||
    context.terminalFocus ||
    context.previewFocus ||
    context.modelPickerOpen ||
    (context.editableFocus && !context.composerFocus) ||
    (isElementOfAnyWindow(event.target) &&
      event.target.closest(
        '[data-keybinding-capture], [data-thread-find-bar], [data-v2-item-type="secret_request"]',
      ))
  )
    return false;
  // The side chat can itself live in a narrow sheet. Other open layers keep their keys.
  for (const layer of doc.querySelectorAll(ESCAPE_LAYER_SELECTOR)) {
    if (layer.closest("[inert], [data-base-ui-inert]")) continue;
    if (layer.matches('[data-slot="sheet-popup"]') && layer.contains(editor)) continue;
    return false;
  }
  // Let Cmd+E use selected text for Find, including a selection outside the current timeline.
  if (isUseSelectionForFindShortcut(event) && doc.getSelection()?.toString()) return false;
  if (!event.repeat && !context.composerFocus) composer.focusWhereLeft();
  return true;
}
