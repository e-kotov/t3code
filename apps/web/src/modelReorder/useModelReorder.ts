import * as AsyncResult from "effect/reactivity/AsyncResult";
import { type PointerEvent as ReactPointerEvent, useLayoutEffect, useRef, useState } from "react";

import { useStableCallback } from "../hooks/useStableCallback";
import { moveKey, neighborInGroup, sortByKeys } from "./modelReorder.logic";
import { createModelReorderMotion } from "./modelReorderMotion";

const DRAG_THRESHOLD_PX = 4;
const SCROLL_EDGE_PX = 24;
const MAX_SCROLL_STEP_PX = 24;

export interface ReorderRow {
  readonly key: string;
  /** Rows only trade places within their group. */
  readonly group: string;
}

/** What a handle calls, stable across renders so memoized rows can take it. */
export type StartModelReorder = (event: ReactPointerEvent<HTMLElement>, key: string) => void;
export type StepModelReorder = (key: string, direction: -1 | 1) => void;

type SaveOrderResult = boolean | AsyncResult.AsyncResult<unknown, unknown> | undefined;

/** The save's result: true or a successful AsyncResult kept the order; anything else did not. */
type SaveOrder = (order: ReadonlyArray<string>) => void | Promise<SaveOrderResult>;

function orderSaved(result: SaveOrderResult | void): boolean {
  if (result === true) return true;
  return typeof result === "object" && result !== null && AsyncResult.isSuccess(result);
}

function scrollParent(element: HTMLElement, view: Window): HTMLElement | null {
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    const { overflowY } = view.getComputedStyle(parent);
    if (overflowY === "auto" || overflowY === "scroll") return parent;
  }
  return null;
}

function visibleBounds(scroller: HTMLElement | null, view: Window) {
  return scroller ? scroller.getBoundingClientRect() : { top: 0, bottom: view.innerHeight };
}

/** A release over the dragged model's own row would otherwise click it, which picks it. */
function swallowRelease(view: Window) {
  const swallow = (event: Event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  view.addEventListener("mouseup", swallow, true);
  view.addEventListener("click", swallow, true);
  view.setTimeout(() => {
    view.removeEventListener("mouseup", swallow, true);
    view.removeEventListener("click", swallow, true);
  }, 0);
}

/** After a cancelled drag the button is still down, and its release would do the same. */
function swallowPendingRelease(view: Window, pointerId: number) {
  const waiting = new AbortController();
  const options = { capture: true, signal: waiting.signal };
  view.addEventListener(
    "pointerup",
    (up) => {
      if (up.pointerId !== pointerId) return;
      waiting.abort();
      swallowRelease(view);
    },
    options,
  );
  // A new press means that release happened outside the window.
  view.addEventListener("pointerdown", () => waiting.abort(), options);
}

/**
 * Drag and keyboard reordering for a list of models. Rows move while the pointer does, so it
 * works in a virtualized list, where a transform on a recycled row would not.
 */
export function useModelReorder({
  listId,
  rows,
  onReorder,
  onMove,
}: {
  /** Names what `rows` and `onReorder` belong to. A drag ends unsaved when it changes. */
  readonly listId: string;
  readonly rows: ReadonlyArray<ReorderRow>;
  readonly onReorder: SaveOrder;
  /** Called before a row moves, e.g. to keep it visible past a list fold. */
  readonly onMove?: ((key: string) => void) | undefined;
}) {
  const [drag, setDrag] = useState<{
    readonly key: string;
    readonly order: ReadonlyArray<string>;
  } | null>(null);
  // A dropped order shows until the saved one changes, so rows don't jump back over a slow link.
  const [dropped, setDropped] = useState<{
    readonly listId: string;
    readonly order: ReadonlyArray<string>;
    readonly replaces: string;
  } | null>(null);
  const activeRef = useRef<{ readonly listId: string; readonly cancel: () => void } | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- ends an active drag in the commit that replaces or unmounts its list, before a release could save its order to the next one
  useLayoutEffect(
    () => () => {
      if (activeRef.current?.listId === listId) activeRef.current.cancel();
    },
    [listId],
  );

  const saved = rows.map((row) => row.key);
  const savedSignature = JSON.stringify(saved);
  const settled =
    dropped?.listId === listId && dropped.replaces === savedSignature ? dropped.order : saved;
  const order = drag?.order ?? settled;

  const commit = useStableCallback((next: ReadonlyArray<string>) => {
    const arranged = sortByKeys(saved, (key) => key, next);
    if (arranged.every((key, index) => key === settled[index])) return;
    const entry = { listId, order: arranged, replaces: savedSignature };
    setDropped(entry);
    void Promise.resolve(onReorder(arranged)).then((result) => {
      if (orderSaved(result)) return;
      setDropped((current) => (current === entry ? null : current));
    });
  });

  const start: StartModelReorder = useStableCallback((event, key) => {
    const handle = event.currentTarget;
    const view = handle.ownerDocument.defaultView;
    const group = handle.dataset.modelReorderGroup;
    const scroller = view && scrollParent(handle, view);
    const container =
      handle.closest<HTMLElement>("[data-model-reorder-list]") ??
      scroller ??
      handle.ownerDocument.documentElement;
    if (event.button !== 0 || activeRef.current || !view || !container || group === undefined)
      return;

    const { pointerId, clientY: startY } = event;
    const listeners = new AbortController();
    let pointerY = startY;
    let dragging = false;
    let frame = 0;
    let next = order;
    const rect = handle.getBoundingClientRect();
    const motion = createModelReorderMotion(
      container,
      view,
      group,
      key,
      startY - (rect.top + rect.bottom) / 2,
    );

    const follow = () => {
      const bounds = visibleBounds(scroller, view);
      const positions = motion.positions();
      const handles = positions
        .filter((row) => row.center >= bounds.top && row.center <= bounds.bottom)
        .toSorted((left, right) => left.center - right.center);
      const shown = new Set(handles.map((row) => row.key));
      const expected = next.filter((candidate) => shown.has(candidate));
      // The last move isn't on screen yet, so the positions belong to the old order.
      if (handles.some((row, index) => row.key !== expected[index])) {
        motion.paint(positions, pointerY, bounds);
        return;
      }
      motion.animateMove(positions);
      motion.paint(positions, pointerY, bounds);
      const y = Math.min(Math.max(pointerY, bounds.top), bounds.bottom);
      let nearest = handles[0];
      for (const row of handles) {
        if (nearest && Math.abs(row.center - y) < Math.abs(nearest.center - y)) nearest = row;
      }
      if (!nearest || nearest.key === key) return;
      motion.capture(motion.positions());
      onMove?.(key);
      next = moveKey(next, key, nearest.key);
      setDrag({ key, order: next });
    };
    const tick = () => {
      const bounds = visibleBounds(scroller, view);
      const above = bounds.top + SCROLL_EDGE_PX - pointerY;
      const below = pointerY - (bounds.bottom - SCROLL_EDGE_PX);
      // The further past the edge, the faster it scrolls.
      const step = Math.min(MAX_SCROLL_STEP_PX, 2 + Math.max(above, below) / 4);
      if (scroller) {
        if (above > 0) scroller.scrollTop -= step;
        else if (below > 0) scroller.scrollTop += step;
      } else if (above > 0) {
        view.scrollBy(0, -step);
      } else if (below > 0) {
        view.scrollBy(0, step);
      }
      follow();
      frame = view.requestAnimationFrame(tick);
    };
    const finish = (save: boolean) => {
      listeners.abort();
      view.cancelAnimationFrame(frame);
      activeRef.current = null;
      motion.clear();
      if (!dragging) return;
      setDrag(null);
      if (save) commit(next);
      else swallowPendingRelease(view, pointerId);
    };
    activeRef.current = { listId, cancel: () => finish(false) };

    const options = { capture: true, signal: listeners.signal };
    view.addEventListener(
      "pointermove",
      (move) => {
        if (move.pointerId !== pointerId) return;
        pointerY = move.clientY;
        if (dragging || Math.abs(pointerY - startY) < DRAG_THRESHOLD_PX) return;
        dragging = true;
        setDrag({ key, order: next });
        motion.paint(motion.positions(), pointerY, visibleBounds(scroller, view));
        frame = view.requestAnimationFrame(tick);
      },
      options,
    );
    view.addEventListener(
      "pointerup",
      (up) => {
        if (up.pointerId !== pointerId) return;
        if (dragging) {
          pointerY = up.clientY;
          follow();
          swallowRelease(view);
        }
        finish(true);
      },
      options,
    );
    view.addEventListener("pointercancel", () => finish(false), options);
    view.addEventListener("blur", () => finish(false), { signal: listeners.signal });
    view.addEventListener(
      "keydown",
      (press) => {
        if (press.key !== "Escape") return;
        // Escape ends the drag, not the picker or dialog around it.
        press.preventDefault();
        press.stopImmediatePropagation();
        finish(false);
      },
      options,
    );
  });

  const step: StepModelReorder = useStableCallback((key, direction) => {
    const groups = new Map(rows.map((row) => [row.key, row.group] as const));
    const target = neighborInGroup(order, groups, key, direction);
    if (target === null) return;
    onMove?.(key);
    commit(moveKey(order, key, target));
  });

  return { order, draggingKey: drag?.key ?? null, start, step };
}
