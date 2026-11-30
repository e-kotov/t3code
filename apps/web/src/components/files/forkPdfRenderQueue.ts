/**
 * pdf.js parses, decodes and extracts text for every page on one worker. When the viewer starts
 * the visible page and its prerendered neighbours together, they share that worker and the page
 * the reader is looking at can take many times longer than it would alone. Pages of a document
 * therefore take turns, and the page nearest the view goes next.
 */

export interface PdfRenderTurn {
  /** Settles when this page may start; never settles for a turn released while it waits. */
  readonly ready: Promise<void>;
  /** Ends a running turn or withdraws a waiting one. Safe to call more than once. */
  readonly release: () => void;
}

interface Waiter {
  readonly distance: () => number;
  readonly start: () => void;
}

interface DocumentQueue {
  running: Waiter | null;
  readonly waiting: Set<Waiter>;
}

const queues = new WeakMap<object, DocumentQueue>();

function startNext(queue: DocumentQueue) {
  let next: Waiter | null = null;
  let nearest = Infinity;
  for (const waiter of queue.waiting) {
    const distance = waiter.distance();
    if (next === null || distance < nearest) {
      next = waiter;
      nearest = distance;
    }
  }
  if (next === null) return;
  queue.waiting.delete(next);
  queue.running = next;
  next.start();
}

/**
 * Waits for this document's next free turn. `distance` is read when a turn frees up, so pages
 * the reader scrolled to while others waited move ahead of them.
 */
export function takePdfRenderTurn(document: object, distance: () => number): PdfRenderTurn {
  let queue = queues.get(document);
  if (!queue) {
    queue = { running: null, waiting: new Set() };
    queues.set(document, queue);
  }
  const owner = queue;
  let start!: () => void;
  const ready = new Promise<void>((resolve) => (start = resolve));
  const waiter: Waiter = { distance, start };
  let released = false;
  owner.waiting.add(waiter);
  // Pages mounted in one commit all ask before the first turn is given, so the nearest one wins.
  queueMicrotask(() => {
    if (owner.running === null) startNext(owner);
  });
  return {
    ready,
    release: () => {
      if (released) return;
      released = true;
      if (owner.running === waiter) {
        owner.running = null;
        startNext(owner);
      } else {
        owner.waiting.delete(waiter);
      }
    },
  };
}

/** Pixels between a page and the visible part of its nearest scrolling ancestor; 0 when in view. */
export function pdfPageDistanceFromView(node: Element | null): number {
  if (!node?.isConnected) return Infinity;
  const page = node.getBoundingClientRect();
  let top = 0;
  let bottom = window.innerHeight;
  for (let parent = node.parentElement; parent; parent = parent.parentElement) {
    const { overflowY } = getComputedStyle(parent);
    if (overflowY !== "auto" && overflowY !== "scroll") continue;
    ({ top, bottom } = parent.getBoundingClientRect());
    break;
  }
  return Math.max(0, top - page.bottom, page.top - bottom);
}
