import { describe, expect, it } from "vite-plus/test";
import { render } from "../../test/render";
import { createSidebarListMotion } from "./Sidebar.motion";

describe("sidebar list motion", () => {
  // regression: #52953 a short list absorbed the release padding and kept it, lifting the shelves
  it("drops release padding a short list's free space absorbs", async () => {
    await using screen = await render(null);
    const viewport = document.createElement("div");
    viewport.dataset.slot = "scroll-area-viewport";
    viewport.style.cssText = "display: flex; flex-direction: column; height: 300px; overflow: auto";
    const list = document.createElement("ul");
    list.style.cssText = "position: relative; flex: 1; margin: 0";
    for (let index = 0; index < 3; index++) {
      const row = document.createElement("li");
      row.style.height = "40px";
      list.append(row);
    }
    const dragSpacer = document.createElement("li");
    dragSpacer.style.cssText = "position: absolute; inset-inline: 0; bottom: -120px; height: 1px";
    list.append(dragSpacer);
    viewport.append(list);
    screen.container.append(viewport);
    const motion = createSidebarListMotion(list);
    motion.update(false);

    viewport.scrollTop = 100;
    motion.release(0);
    dragSpacer.remove();
    motion.update(false);

    expect(list.style.paddingBottom).toBe("");
    expect(viewport.scrollTop).toBe(0);
    motion.dispose();
  });

  it("animates only rows whose move passes the viewport", async () => {
    await using screen = await render(null);
    const viewport = document.createElement("div");
    viewport.dataset.slot = "scroll-area-viewport";
    viewport.style.cssText = "height: 300px; overflow: auto; overflow-anchor: none";
    const list = document.createElement("ul");
    list.style.position = "relative";
    const rows = Array.from({ length: 200 }, () => {
      const row = document.createElement("li");
      row.style.height = "40px";
      return row;
    });
    list.append(...rows);
    viewport.append(list);
    screen.container.append(viewport);
    viewport.scrollTop = 4000;
    const motion = createSidebarListMotion(list);
    motion.update(false);

    const last = rows.at(-1)!;
    list.prepend(last);
    motion.update(true);

    expect(rows[102]!.getAnimations()).toHaveLength(1);
    expect(last.getAnimations()).toHaveLength(1);
    expect(list.getAnimations({ subtree: true }).length).toBeLessThan(20);
    motion.dispose();
  });

  it("replaces only the matching fading row on a rapid group reopen", async () => {
    await using screen = await render(null);
    const list = document.createElement("ul");
    list.style.position = "relative";
    const scopedRow = (id: string) => {
      const row = document.createElement("li");
      row.style.height = "40px";
      const child = document.createElement("div");
      child.dataset.sidebarRow = id;
      row.append(child);
      return row;
    };
    const first = scopedRow("machine-a:thread");
    const second = scopedRow("machine-b:thread");
    list.append(first, second);
    screen.container.append(list);
    const motion = createSidebarListMotion(list);
    try {
      motion.update(false);
      first.remove();
      second.remove();
      motion.update(true);
      const fading = Array.from(list.children).filter(
        (row) => row.getAttribute("aria-hidden") === "true",
      );
      expect(fading).toHaveLength(2);
      const [firstClone, secondClone] = fading;
      const exit = firstClone!.getAnimations()[0]!;
      exit.pause();
      exit.currentTime = 75;
      const opacity = 1 - exit.effect!.getComputedTiming().progress!;
      expect(opacity).toBeGreaterThan(0);
      expect(opacity).toBeLessThan(1);

      const returning = scopedRow("machine-a:thread");
      list.prepend(returning);
      motion.update(true);
      expect(firstClone!.isConnected).toBe(false);
      expect(secondClone!.isConnected).toBe(true);
      expect(returning.getAnimations()).toHaveLength(1);
      const entry = returning.getAnimations()[0]!.effect as KeyframeEffect;
      expect(Number(entry.getKeyframes()[0]!.opacity)).toBeCloseTo(opacity);
      expect(Array.from(list.children).filter((row) => !row.hasAttribute("aria-hidden"))).toEqual([
        returning,
      ]);
      motion.update(false);
      expect(Array.from(list.children)).toEqual([returning]);
    } finally {
      motion.dispose();
    }
  });
});
