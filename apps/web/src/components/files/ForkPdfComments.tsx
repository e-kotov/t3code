import {
  fileCommentSelection,
  useTypeToFileComment,
  type FileCommentInput,
} from "./forkFileCommentInput";
import type { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { useGT } from "gt-react";
import { QuoteIcon } from "lucide-react";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { ForkFileCommentAnnotation } from "./ForkFileCommentAnnotation";
import { Button } from "~/components/ui/button";
import { type DraftId, useComposerDraftStore } from "~/composerDraftStore";
import {
  isSelectionRectVisible,
  observeFileSelectionActions,
  resolveSelectionActionPosition,
  type SelectionActionPoint,
} from "./forkFileSelectionActions";
import { nextFileCommentId } from "./fileCommentAnnotations";
import { FILE_TEXT_QUOTE_MAX_LENGTH } from "./forkFileSublineComments";
import {
  buildPdfReviewComment,
  capturePdfTextSelection,
  type PdfTextSelection,
} from "./forkPdfComments";
import { ForkSublineQuoteBadge } from "./ForkSourceSelectionToolbar";

interface PdfCommentTarget {
  readonly environmentId: EnvironmentId;
  readonly projectId?: ProjectId | undefined;
  readonly composerDraftTarget: ScopedThreadRef | DraftId;
  readonly absolutePath: string;
  readonly relativePath: string;
}

interface PdfCommentDraft {
  readonly id: string;
  readonly selection: PdfTextSelection;
  readonly anchor: SelectionActionPoint;
  readonly text: string;
  readonly input?: FileCommentInput | undefined;
}

/**
 * Selecting text in the in-app PDF viewer offers Comment, which adds the quote with its file and
 * pages to the composer as Markdown previews do. Chromium's viewer runs in its own process, so
 * its selections never reach this page.
 */
export function ForkPdfComments(props: {
  readonly target: PdfCommentTarget | undefined;
  readonly children: ReactNode;
}) {
  const target = props.target;
  if (!target) return props.children;
  const draft = target.composerDraftTarget;
  const key = JSON.stringify([
    target.environmentId,
    target.projectId,
    typeof draft === "string" ? draft : [draft.environmentId, draft.threadId],
    target.absolutePath,
    target.relativePath,
  ]);
  return (
    <PdfCommentSurface key={key} target={target}>
      {props.children}
    </PdfCommentSurface>
  );
}

function PdfCommentSurface(props: {
  readonly target: PdfCommentTarget;
  readonly children: ReactNode;
}) {
  const { environmentId, projectId, composerDraftTarget, relativePath } = props.target;
  const gt = useGT();
  const addReviewComment = useComposerDraftStore((store) => store.addReviewComment);
  const [surface, setSurface] = useState<HTMLDivElement | null>(null);
  const [selection, setSelection] = useState<{
    readonly quote: PdfTextSelection;
    readonly position: SelectionActionPoint;
    readonly range: NonNullable<ReturnType<typeof fileCommentSelection>>;
  } | null>(null);
  const [draft, setDraft] = useState<PdfCommentDraft | null>(null);
  const toolbarRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const actionsRef = useRef<ReturnType<typeof observeFileSelectionActions> | null>(null);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- clamps the floating Comment button inside the window before paint
  useLayoutEffect(() => {
    const toolbar = toolbarRef.current;
    if (!toolbar || !selection) return;
    const rect = toolbar.getBoundingClientRect();
    const { x, y } = selection.position;
    toolbar.style.left = `${Math.max(8, Math.min(x, window.innerWidth - rect.width - 8))}px`;
    toolbar.style.top = `${Math.max(8, Math.min(y, window.innerHeight - rect.height - 8))}px`;
  }, [selection]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- clamps the comment popover inside the window before paint
  useLayoutEffect(() => {
    const popover = popoverRef.current;
    if (!popover || !draft) return;
    const rect = popover.getBoundingClientRect();
    const { x, y } = draft.anchor;
    popover.style.left = `${Math.max(8, Math.min(x, window.innerWidth - rect.width - 8))}px`;
    popover.style.top = `${Math.max(8, Math.min(y, window.innerHeight - rect.height - 8))}px`;
    popover.style.visibility = "visible";
  }, [draft]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- observes text selections in the PDF text layers to place the floating Comment button
  useEffect(() => {
    if (!surface) return;
    const clear = () => setSelection(null);
    const update = (pointer: SelectionActionPoint | null) => {
      const native = window.getSelection();
      const quote = capturePdfTextSelection(surface, native);
      const endpoints = fileCommentSelection();
      if (!quote || !endpoints || !native) {
        clear();
        return;
      }
      const range = native.getRangeAt(0);
      const start =
        range.startContainer instanceof Element
          ? range.startContainer
          : range.startContainer.parentElement;
      const region = start?.closest<HTMLElement>("[role='region']") ?? surface;
      const bounds = region.getBoundingClientRect();
      const rect = range.getBoundingClientRect();
      if (!isSelectionRectVisible(rect, [bounds])) {
        clear();
        return;
      }
      const rects = range.getClientRects();
      const last = rects.item(rects.length - 1) ?? rect;
      const pointerOnText =
        pointer !== null &&
        pointer.x >= rect.left - 12 &&
        pointer.x <= rect.right + 12 &&
        pointer.y >= rect.top - 12 &&
        pointer.y <= rect.bottom + 12;
      setSelection({
        range: endpoints,
        quote,
        position: resolveSelectionActionPosition({
          bounds,
          selectionRect: last,
          pointer: pointerOnText ? pointer : null,
          viewport: { width: window.innerWidth, height: window.innerHeight },
        }),
      });
    };
    const actions = observeFileSelectionActions({
      element: surface,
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
  }, [surface]);

  const tooLong = (selection?.quote.text.length ?? 0) > FILE_TEXT_QUOTE_MAX_LENGTH;
  const begin = (input?: FileCommentInput) => {
    if (!selection || tooLong) return;
    window.getSelection()?.removeAllRanges();
    actionsRef.current?.cancel();
    setSelection(null);
    setDraft({
      id: nextFileCommentId(),
      selection: selection.quote,
      anchor: selection.position,
      text: input?.text ?? "",
      input,
    });
  };
  useTypeToFileComment(surface, () =>
    selection && !tooLong && !draft ? { range: selection.range, begin } : null,
  );

  const pages = draft?.selection;
  const rangeLabel = !pages
    ? ""
    : pages.startPage === pages.endPage
      ? gt`Page ${{ number: String(pages.startPage) }}`
      : gt`Pages ${{ start: String(pages.startPage) }} to ${{ end: String(pages.endPage) }}`;

  return (
    <div ref={setSurface} data-pdf-comment-surface className="contents">
      {props.children}
      {selection
        ? createPortal(
            <Button
              ref={toolbarRef}
              type="button"
              size="xs"
              variant="glass"
              disabled={tooLong}
              data-file-comment-ui
              aria-label={tooLong ? gt`Shorten selection` : gt`Add a comment`}
              className="fixed z-50 max-w-[calc(100vw-1rem)]"
              style={{ left: selection.position.x, top: selection.position.y }}
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => begin()}
              onKeyDown={(event) => {
                event.stopPropagation();
                if (event.key === "Escape" && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  actionsRef.current?.cancel();
                  setSelection(null);
                }
              }}
            >
              <QuoteIcon aria-hidden="true" className="size-3.5" />
              {tooLong ? gt`Shorten selection` : gt({ context: "verb, submit button" })`Comment`}
            </Button>,
            document.body,
          )
        : null}
      {draft
        ? createPortal(
            <div
              ref={popoverRef}
              data-file-comment-ui
              data-diff-comment-annotation
              style={{ visibility: "hidden", left: 8, top: 8 }}
              className="fixed z-50 w-[min(24rem,calc(100vw-1rem))] overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-lg"
            >
              <div className="border-b border-border/60 bg-muted/30 px-3 py-1.5 text-2xs font-medium text-muted-foreground">
                {rangeLabel}
              </div>
              <ForkSublineQuoteBadge text={draft.selection.text} />
              <ForkFileCommentAnnotation
                environmentId={environmentId}
                projectId={projectId}
                ownerKey={JSON.stringify([composerDraftTarget, relativePath, draft.id])}
                kind="draft"
                rangeLabel={rangeLabel}
                text={draft.text}
                commentInput={draft.input}
                onTextChange={(text) =>
                  setDraft((current) => (current?.id === draft.id ? { ...current, text } : current))
                }
                onCancel={() => setDraft(null)}
                onComment={(text) => {
                  addReviewComment(
                    composerDraftTarget,
                    buildPdfReviewComment({
                      id: draft.id,
                      filePath: relativePath,
                      selection: draft.selection,
                      text,
                    }),
                  );
                  setDraft(null);
                }}
              />
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
