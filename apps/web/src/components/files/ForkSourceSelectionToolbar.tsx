import { useGT } from "gt-react";
import { QuoteIcon } from "lucide-react";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { dismissChatOverlaysIn } from "~/components/chat/dismissChatOverlaysIn";
import { Button } from "~/components/ui/button";
import { useOwnerWindow } from "~/lib/ownerWindow";
import {
  isSelectionRectVisible,
  observeFileSelectionActions,
  resolveSelectionActionPosition,
  type SelectionActionPoint,
} from "./forkFileSelectionActions";
import {
  FILE_TEXT_QUOTE_MAX_LENGTH,
  captureShadowSourceTextSelection,
  type SourceSelection,
} from "./forkFileSublineComments";

import {
  fileCommentSelection,
  useTypeToFileComment,
  type FileCommentInput,
} from "./forkFileCommentInput";

interface CapturedSourceSelection {
  readonly selection: SourceSelection;
  readonly range: NonNullable<ReturnType<typeof fileCommentSelection>>;
  readonly shadowRoot: ShadowRoot;
  readonly position: SelectionActionPoint;
}

export function captureFileCommentSelection(shadowRoot: ShadowRoot, contents: string) {
  const captured = captureShadowSourceTextSelection(
    shadowRoot,
    contents,
    shadowRoot.ownerDocument.defaultView?.getSelection() ?? null,
  );
  const range = fileCommentSelection(shadowRoot);
  return captured && range ? { captured, range } : null;
}

export function ForkSublineQuoteBadge({ text }: { readonly text: string }) {
  const snippet = text.replace(/\s+/g, " ").trim();
  if (snippet.length === 0) return null;
  return (
    <div
      data-file-comment-ui
      className="mx-3 mt-1 mb-0.5 flex items-center gap-1.5 border-s-2 border-primary/45 bg-muted/40 px-2 py-1 font-sans text-2xs text-muted-foreground"
    >
      <QuoteIcon className="size-3 shrink-0 text-primary/70" aria-hidden="true" />
      <span className="min-w-0 truncate">{snippet}</span>
    </div>
  );
}

export function ForkSourceSelectionToolbar({
  surfaceEl,
  portalTarget,
  contents,
  readContents,
  disabled = false,
  onComment,
  onQuote,
}: {
  readonly surfaceEl: HTMLElement | null;
  readonly portalTarget?: HTMLElement | null | undefined;
  readonly contents: string;
  readonly readContents?: (() => string) | undefined;
  readonly disabled?: boolean | undefined;
  readonly onComment: (selection: SourceSelection, input?: FileCommentInput) => void;
  readonly onQuote?: ((selection: SourceSelection) => void) | undefined;
}) {
  const gt = useGT();
  const view = useOwnerWindow();
  const [selection, setSelection] = useState<CapturedSourceSelection | null>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const actionsRef = useRef<ReturnType<typeof observeFileSelectionActions> | null>(null);
  const getContents = useEffectEvent(() => readContents?.() ?? contents);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- clamps the floating toolbar button inside the window bounds before paint
  useLayoutEffect(() => {
    const toolbar = toolbarRef.current;
    if (!toolbar || !selection) return;
    const rect = toolbar.getBoundingClientRect();
    toolbar.style.left = `${Math.max(8, Math.min(selection.position.x, window.innerWidth - rect.width - 8))}px`;
    toolbar.style.top = `${Math.max(8, Math.min(selection.position.y, window.innerHeight - rect.height - 8))}px`;
  }, [selection]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- subscribes to shadow-root source text selection changes to position the floating Comment button
  useEffect(() => {
    if (!surfaceEl || disabled) return;
    const clear = () => setSelection(null);
    const update = (pointer: SelectionActionPoint | null) => {
      const shadowRoot = surfaceEl.querySelector("diffs-container")?.shadowRoot;
      if (!shadowRoot) {
        clear();
        return;
      }
      const currentContents = getContents();
      const selection = captureFileCommentSelection(shadowRoot, currentContents);
      if (!selection) {
        clear();
        return;
      }
      const { captured, range } = selection;
      const scroller = surfaceEl.classList.contains("file-preview-virtualizer")
        ? surfaceEl
        : (surfaceEl.querySelector<HTMLElement>(".file-preview-virtualizer") ?? surfaceEl);
      const bounds = scroller.getBoundingClientRect();
      if (!isSelectionRectVisible(captured.rect, [bounds])) {
        clear();
        return;
      }
      const pointerOnText =
        pointer !== null &&
        pointer.x >= captured.rect.left - 12 &&
        pointer.x <= captured.rect.right + 12 &&
        pointer.y >= captured.rect.top - 12 &&
        pointer.y <= captured.rect.bottom + 12;
      setSelection({
        range,
        shadowRoot,
        selection: {
          contents: currentContents,
          startLine: captured.startLine,
          endLine: captured.endLine,
          column: captured.column,
          quote: captured.quote,
        },
        position: resolveSelectionActionPosition({
          bounds,
          selectionRect: captured.lastRect,
          pointer: pointerOnText ? pointer : null,
          viewport: { width: window.innerWidth, height: window.innerHeight },
        }),
      });
    };

    const actions = observeFileSelectionActions({
      element: surfaceEl,
      getActionElement: () => toolbarRef.current,
      restoreAfterScroll: true,
      onSelection: update,
      onDismiss: clear,
    });
    actionsRef.current = actions;
    document.addEventListener("selectionchange", actions.selectionChanged);
    return () => {
      document.removeEventListener("selectionchange", actions.selectionChanged);
      actions.dispose();
      actionsRef.current = null;
    };
  }, [disabled, surfaceEl]);

  const tooLong = (selection?.selection.quote.text.length ?? 0) > FILE_TEXT_QUOTE_MAX_LENGTH;
  const dismiss = () => {
    surfaceEl?.ownerDocument.getSelection()?.removeAllRanges();
    actionsRef.current?.cancel();
    setSelection(null);
  };
  const begin = (input?: FileCommentInput) => {
    if (!selection || tooLong || disabled) return;
    dismiss();
    onComment(selection.selection, input);
  };
  useTypeToFileComment(surfaceEl, () =>
    selection && !tooLong && !disabled
      ? { range: selection.range, shadowRoot: selection.shadowRoot, begin }
      : null,
  );
  if (!selection || disabled) return null;
  return createPortal(
    <div
      ref={toolbarRef}
      data-file-comment-ui
      className="fixed z-50 flex max-w-[calc(100vw-1rem)] gap-1"
      style={{ left: selection.position.x, top: selection.position.y }}
      onPointerDown={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape" && !event.nativeEvent.isComposing) {
          event.preventDefault();
          actionsRef.current?.cancel();
          setSelection(null);
        }
      }}
    >
      {onQuote ? (
        <Button
          type="button"
          size="xs"
          variant="glass"
          aria-label={gt`Quote selection in composer`}
          onClick={() => {
            dismiss();
            onQuote(selection.selection);
            dismissChatOverlaysIn(view);
          }}
        >
          <QuoteIcon aria-hidden="true" className="size-3.5" />
          {gt({ context: "verb, quotes selected code into the prompt" })`Quote`}
        </Button>
      ) : null}
      <Button
        type="button"
        size="xs"
        variant="glass"
        disabled={tooLong}
        aria-label={tooLong ? gt`Shorten selection` : gt`Add a comment`}
        onClick={() => begin()}
      >
        <QuoteIcon aria-hidden="true" className="size-3.5" />
        {tooLong ? gt`Shorten selection` : gt({ context: "verb, submit button" })`Comment`}
      </Button>
    </div>,
    portalTarget ?? surfaceEl?.ownerDocument.body ?? document.body,
  );
}
