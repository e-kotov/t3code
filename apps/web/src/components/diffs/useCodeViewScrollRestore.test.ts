import type { CodeViewScrollTarget } from "@pierre/diffs";
import { describe, expect, it } from "vite-plus/test";

import { createCodeViewScrollRestore } from "./useCodeViewScrollRestore";

const rect = (top: number, bottom = top + 20) => ({ top, bottom, left: 0, width: 600 }) as DOMRect;

// A file whose first readable row under the sticky header is `topLineNumber`.
function renderedFile(topLineNumber: number, fallback = false) {
  const root = {
    elementsFromPoint: fallback
      ? undefined
      : () => [
          { closest: () => ({ getRootNode: () => ({}), getAttribute: () => "999" }) },
          { closest: () => row },
        ],
    elementFromPoint: () => ({ closest: () => row }),
  };
  const row = {
    getRootNode: (): object => root,
    getAttribute: (name: string) =>
      name === "data-line" ? String(topLineNumber) : "change-addition",
    closest: () => null,
    getBoundingClientRect: () => rect(33),
    nextElementSibling: null,
  };
  return {
    id: "notes.txt",
    element: {
      getBoundingClientRect: () => rect(-500, 2000),
      // The menu that switches the diff still covers it when the viewer detaches.
      shadowRoot: root,
    } as unknown as HTMLElement,
  };
}

function splitRow(lineNumber: number, lineType: string, pane: "deletions" | "additions") {
  return {
    getAttribute: (name: string) => (name === "data-line" ? String(lineNumber) : lineType),
    closest: (selector: string) =>
      selector === (pane === "deletions" ? "[data-deletions]" : "[data-additions]") ? {} : null,
    getBoundingClientRect: () => rect(33),
    nextElementSibling: null,
  };
}

function splitViewer(hits: Partial<Record<number, ReturnType<typeof splitRow>>>) {
  const root = {
    elementsFromPoint: (x: number) => [
      {
        closest: () => {
          const row = hits[x];
          return row ? { ...row, getRootNode: (): object => root } : null;
        },
      },
    ],
  };
  const instance = {
    scrollHeight: 10_000,
    height: 500,
    scrollTop: 644,
    getHeight: () => instance.height,
    getScrollHeight: () => instance.scrollHeight,
    getScrollTop: () => instance.scrollTop,
    getRenderedItems: () => [
      {
        id: "notes.txt",
        element: {
          getBoundingClientRect: () => rect(-500, 2000),
          shadowRoot: root,
        } as unknown as HTMLElement,
      },
    ],
    getTopForItem: (id: string) => (id === "notes.txt" ? 120 : undefined),
    getContainerElement: () => ({ getBoundingClientRect: () => rect(0) }) as unknown as HTMLElement,
  };
  const targets: CodeViewScrollTarget[] = [];
  return {
    instance,
    targets,
    getInstance: () => instance,
    scrollTo: (target: CodeViewScrollTarget) => {
      targets.push(target);
    },
  };
}

function viewer(scrollHeight: number, height = 500, topLineNumber: number | null = null) {
  const instance = {
    scrollHeight,
    height,
    scrollTop: 0,
    getHeight: () => instance.height,
    getScrollHeight: () => instance.scrollHeight,
    getScrollTop: () => instance.scrollTop,
    getRenderedItems: () =>
      topLineNumber === null ? [{ id: "notes.txt" }] : [renderedFile(topLineNumber)],
    getTopForItem: (id: string) => (id === "notes.txt" ? 120 : undefined),
    getContainerElement: () =>
      topLineNumber === null
        ? undefined
        : ({ getBoundingClientRect: () => rect(0) } as unknown as HTMLElement),
  };
  // Where Pierre lands each request: an item target at its top less the offset, clamped.
  const scrolls: number[] = [];
  const targets: CodeViewScrollTarget[] = [];
  return {
    instance,
    scrolls,
    targets,
    getInstance: () => instance,
    scrollTo: (target: CodeViewScrollTarget) => {
      targets.push(target);
      if (target.type !== "item") return;
      const top = 120 - (target.offset ?? 0);
      scrolls.push(Math.max(0, Math.min(top, instance.scrollHeight - instance.height)));
    },
  };
}

function mount(
  scopeKey: string,
  view: Parameters<ReturnType<typeof createCodeViewScrollRestore>["attach"]>[0],
  settled = true,
  loadMore: (() => void) | null = null,
) {
  const restore = createCodeViewScrollRestore();
  restore.update(scopeKey, settled, loadMore);
  restore.attach(view);
  return restore;
}

describe("createCodeViewScrollRestore", () => {
  // 9500 is the very end and 9469 sits within the last sticky header's height of it.
  it.each([4000])(
    "puts a remounted viewer back at its scope's position %i, not another scope's",
    (scrollTop) => {
      const first = viewer(10_000);
      mount(`thread-a-${scrollTop}`, first).onScroll(scrollTop, first.instance);
      const other = viewer(10_000);
      mount(`thread-b-${scrollTop}`, other).onScroll(1200, other.instance);

      const again = viewer(10_000);
      mount(`thread-a-${scrollTop}`, again);
      expect(again.scrolls).toEqual([scrollTop]);
    },
  );

  // Rows not drawn since the remount, such as review threads, have estimated heights.
  it("puts a remounted viewer back at the line it left, not the same offset", () => {
    const first = viewer(10_000, 500, 18);
    const left = mount("line-scope", first);
    first.instance.scrollTop = 644;
    left.onScroll(644, first.instance);
    left.attach(null);

    const again = viewer(10_160);
    mount("line-scope", again);
    expect(again.targets).toEqual([
      { type: "line", id: "notes.txt", lineNumber: 18, side: "additions", align: "start" },
    ]);
  });

  it("uses the single-hit API when multi-hit lookup is unavailable", () => {
    const first = viewer(10_000, 500, 18);
    first.instance.getRenderedItems = () => [renderedFile(18, true)];
    const left = mount("fallback-api", first);
    first.instance.scrollTop = 644;
    left.onScroll(644, first.instance);
    left.attach(null);
    const again = viewer(10_160);
    mount("fallback-api", again);
    expect(again.targets).toEqual([
      { type: "line", id: "notes.txt", lineNumber: 18, side: "additions", align: "start" },
    ]);
  });

  it.each([false, true])(
    "only probes below a separator inside the current file (%s)",
    (outside) => {
      const first = viewer(10_000, 500, 18);
      const seen: number[] = [];
      const root = {
        elementsFromPoint: (_x: number, y: number) => {
          seen.push(y);
          return [
            {
              closest: (selector: string) =>
                y === 33
                  ? selector === "[data-separator]"
                    ? separator
                    : null
                  : selector === "[data-line]"
                    ? row
                    : null,
            },
          ];
        },
      };
      const separator = {
        getRootNode: (): object => root,
        getBoundingClientRect: () => rect(30, outside ? 1999 : 50),
      };
      const row = {
        ...splitRow(24, "change-addition", "additions"),
        getRootNode: (): object => root,
      };
      first.instance.getRenderedItems = () => [
        {
          id: "notes.txt",
          element: {
            getBoundingClientRect: () => rect(-500, 2000),
            shadowRoot: root,
          } as unknown as HTMLElement,
        },
      ];
      const left = mount("separator-" + outside, first);
      first.instance.scrollTop = 644;
      left.onScroll(644, first.instance);
      left.attach(null);
      const again = viewer(10_160);
      mount("separator-" + outside, again);
      if (outside) {
        expect(seen.every((y) => y === 33)).toBe(true);
        expect(again.scrolls).toEqual([644]);
      } else {
        expect(seen).toContain(51);
        expect(again.targets).toEqual([
          { type: "line", id: "notes.txt", lineNumber: 24, side: "additions", align: "start" },
        ]);
      }
    },
  );
  it("anchors split diff scroll restore to the additions pane when the midpoint hits the gutter", () => {
    const first = splitViewer({ 450: splitRow(24, "change-addition", "additions") });
    const left = mount("split-add", first);
    left.onScroll(644, first.instance);
    left.attach(null);

    const again = viewer(10_160);
    mount("split-add", again);
    expect(again.targets).toEqual([
      { type: "line", id: "notes.txt", lineNumber: 24, side: "additions", align: "start" },
    ]);
  });

  it("falls back to the deletions pane and keeps its side for a context row", () => {
    const first = splitViewer({ 150: splitRow(9, "context", "deletions") });
    const left = mount("split-ctx-del", first);
    left.onScroll(644, first.instance);
    left.attach(null);

    const again = viewer(10_160);
    mount("split-ctx-del", again);
    expect(again.targets).toEqual([
      { type: "line", id: "notes.txt", lineNumber: 9, side: "deletions", align: "start" },
    ]);
  });
});
