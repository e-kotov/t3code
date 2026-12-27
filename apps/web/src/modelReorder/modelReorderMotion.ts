import "./modelReorderMotion.css";

function surfaceOf(handle: HTMLElement): HTMLElement {
  return handle.closest<HTMLElement>('[data-model-slug], [data-slot="combobox-item"]') ?? handle;
}

interface RowPosition {
  readonly key: string;
  readonly surface: HTMLElement;
  readonly center: number;
  readonly visualCenter: number;
}

/** Keep geometry in layout coordinates even while the rows are visually moving. */
export function createModelReorderMotion(
  container: HTMLElement,
  view: Window,
  group: string,
  key: string,
  grabOffset: number,
) {
  const selector = `[data-model-reorder-group="${CSS.escape(group)}"]`;
  const animations = new Map<HTMLElement, { key: string; animation: Animation }>();
  const layers = new Set<HTMLElement>();
  let lifted: HTMLElement | null = null;
  let liftOffset = 0;
  let beforeMove: ReadonlyMap<string, RowPosition> | null = null;
  let scrollBeforeMove = 0;
  const scrollOffset = () => container.getBoundingClientRect().top - container.scrollTop;

  function clearLift() {
    if (lifted) {
      lifted.removeAttribute("data-model-reorder-lifted");
      lifted.style.removeProperty("--model-reorder-y");
    }
    for (const layer of layers) layer.removeAttribute("data-model-reorder-layer");
    layers.clear();
    lifted = null;
    liftOffset = 0;
  }

  function positions(): RowPosition[] {
    const rows = [...container.querySelectorAll<HTMLElement>(selector)].flatMap((handle) => {
      const rowKey = handle.dataset.modelReorderKey;
      if (rowKey === undefined) return [];
      const surface = surfaceOf(handle);
      const moving = animations.get(surface);
      if (moving && moving.key !== rowKey) {
        moving.animation.cancel();
        animations.delete(surface);
      }
      if (surface === lifted && rowKey !== key) clearLift();
      const { top, bottom } = handle.getBoundingClientRect();
      const visualCenter = (top + bottom) / 2;
      const translated =
        surface === lifted
          ? liftOffset
          : animations.has(surface)
            ? Number.parseFloat(view.getComputedStyle(surface).translate.split(" ")[1] ?? "0") || 0
            : 0;
      return [{ key: rowKey, surface, center: visualCenter - translated, visualCenter }];
    });
    if (animations.size > 0) {
      const shown = new Map(rows.map((row) => [row.surface, row.key]));
      for (const [surface, moving] of animations) {
        if (shown.get(surface) === moving.key) continue;
        moving.animation.cancel();
        animations.delete(surface);
      }
    }
    return rows;
  }

  function paint(
    rows: ReadonlyArray<RowPosition>,
    pointerY: number,
    bounds: { readonly top: number; readonly bottom: number },
  ) {
    const row = rows.find((candidate) => candidate.key === key);
    if (!row) {
      clearLift();
      return;
    }
    if (lifted !== row.surface) {
      clearLift();
      lifted = row.surface;
      lifted.setAttribute("data-model-reorder-lifted", "");
      // A virtualizer positions rows in their own stacking contexts.
      for (
        let parent = lifted.parentElement;
        parent && parent !== container;
        parent = parent.parentElement
      ) {
        parent.setAttribute("data-model-reorder-layer", "");
        layers.add(parent);
      }
    }
    const halfHeight = Math.min(row.surface.offsetHeight / 2, (bounds.bottom - bounds.top) / 2);
    const center = Math.min(
      Math.max(pointerY - grabOffset, bounds.top + halfHeight),
      bounds.bottom - halfHeight,
    );
    liftOffset = center - row.center;
    lifted.style.setProperty("--model-reorder-y", `${liftOffset}px`);
  }

  function capture(rows: ReadonlyArray<RowPosition>) {
    beforeMove = new Map(rows.map((row) => [row.key, row]));
    scrollBeforeMove = scrollOffset();
  }

  function animateMove(rows: ReadonlyArray<RowPosition>) {
    const before = beforeMove;
    beforeMove = null;
    if (!before || view.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const scrolled = scrollOffset() - scrollBeforeMove;
    for (const row of rows) {
      const previous = before.get(row.key);
      if (!previous || row.key === key || previous.surface !== row.surface) continue;
      const distance = previous.visualCenter + scrolled - row.center;
      animations.get(row.surface)?.animation.cancel();
      animations.delete(row.surface);
      if (Math.abs(distance) < 1) continue;
      const animation = row.surface.animate(
        [{ translate: `0 ${distance}px` }, { translate: "0 0px" }],
        { duration: 140, easing: "ease-out" },
      );
      animations.set(row.surface, { key: row.key, animation });
      animation.onfinish = () => {
        if (animations.get(row.surface)?.animation === animation) animations.delete(row.surface);
      };
    }
  }

  function clear() {
    clearLift();
    for (const { animation } of animations.values()) animation.cancel();
    animations.clear();
    beforeMove = null;
  }

  return { positions, paint, capture, animateMove, clear };
}
