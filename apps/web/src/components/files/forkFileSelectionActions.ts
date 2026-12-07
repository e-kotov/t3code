import { observeSelectionActions } from "~/lib/selectionActions";

export { isSelectionRectVisible } from "~/lib/selectionActions";

export type SelectionActionPoint = { x: number; y: number };

export function resolveSelectionActionPosition(options: {
  bounds: { left: number; top: number; width: number; height: number };
  selectionRect: { right: number; bottom: number } | null;
  pointer: SelectionActionPoint | null;
  viewport: { width: number; height: number };
}): SelectionActionPoint {
  const { bounds, selectionRect, pointer, viewport } = options;
  const preferred = pointer ?? {
    x: selectionRect?.right ?? bounds.left + bounds.width - 140,
    y: selectionRect ? selectionRect.bottom + 4 : bounds.top + 12,
  };
  return {
    x: Math.max(
      8,
      Math.min(Math.max(bounds.left, preferred.x), bounds.left + bounds.width, viewport.width - 8),
    ),
    y: Math.max(
      8,
      Math.min(Math.max(bounds.top, preferred.y), bounds.top + bounds.height, viewport.height - 8),
    ),
  };
}

export function observeFileSelectionActions({
  onSelection,
  onDismiss,
  ...options
}: Omit<Parameters<typeof observeSelectionActions>[0], "onSelection"> & {
  onSelection: (pointer: SelectionActionPoint | null) => void;
}) {
  const document = options.element.ownerDocument;
  const view = document.defaultView!;
  let pointer: SelectionActionPoint | null = null;
  let wasPending = false;
  const clearPointer = () => {
    pointer = null;
  };
  const actions = observeSelectionActions({
    ...options,
    onSelection: () => onSelection(pointer),
    onDismiss(reason) {
      clearPointer();
      onDismiss(reason);
    },
  });
  const beforeMouseUp = () => {
    wasPending = actions.pending;
  };
  const afterMouseUp = (event: MouseEvent) => {
    // Only the mouseup that makes the observer schedule a selection supplies an anchor.
    if (event.button !== 0 || wasPending || !actions.pending) return;
    pointer =
      event.detail >= 2 && options.immediateMultiClick
        ? null
        : { x: event.clientX, y: event.clientY };
  };
  const onPointerDown = (event: PointerEvent) => {
    if (event.isPrimary) clearPointer();
  };
  document.addEventListener("pointerdown", onPointerDown, true);
  document.addEventListener("keydown", clearPointer, true);
  view.addEventListener("mouseup", beforeMouseUp, true);
  view.addEventListener("mouseup", afterMouseUp);
  return {
    get pending() {
      return actions.pending;
    },
    cancel() {
      clearPointer();
      actions.cancel();
    },
    selectionChanged: actions.selectionChanged,
    dispose() {
      actions.dispose();
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", clearPointer, true);
      view.removeEventListener("mouseup", beforeMouseUp, true);
      view.removeEventListener("mouseup", afterMouseUp);
    },
  };
}
