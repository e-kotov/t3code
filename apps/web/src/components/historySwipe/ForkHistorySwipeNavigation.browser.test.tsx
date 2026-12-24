import type { DesktopBridge } from "@t3tools/contracts/ipc";
import { describe, expect, it, vi } from "vite-plus/test";

import { fakeTimers, render, stubGlobal } from "../../../test/render";
import { ForkHistorySwipeNavigation } from "./ForkHistorySwipeNavigation";

const navigateHistory = vi.hoisted(() => vi.fn());
vi.mock("../../navigationHistory", () => ({ canNavigateHistory: () => true, navigateHistory }));

type Bridge = NonNullable<DesktopBridge["forkHistorySwipe"]>;
type Listener = Parameters<Bridge["subscribe"]>[0];
const WALL_TIME = 100_000;
const PAGE_TIME = 1_000;

function mockBridge(available = true) {
  let receive: Listener | undefined;
  let receiveScrollEnd: (() => void) | undefined;
  const forkHistorySwipe: Bridge = {
    isAvailable: async () => available,
    subscribe(listener) {
      receive = listener;
      return () => (receive = undefined);
    },
  };
  return {
    globals: stubGlobal("desktopBridge", {
      forkHistorySwipe,
      getWindowZoomFactor: () => 1,
      onTrackpadScrollBegin: () => () => undefined,
      onTrackpadScrollEnd: (listener: () => void) => {
        receiveScrollEnd = listener;
        return () => (receiveScrollEnd = undefined);
      },
    }),
    chromiumScrollEnd: () => receiveScrollEnd?.(),
    phase: (kind: "begin" | "cancel", offset: number) =>
      receive?.({ kind, at: WALL_TIME + offset }),
    end: (deltaX: number, offset = 30, travelY = 0) =>
      receive?.({
        kind: "end",
        at: WALL_TIME + offset,
        deltaX,
        travelX: Math.abs(deltaX),
        travelY,
      }),
  };
}

function wheel(target: Element, deltaX: number, offset: number, init?: WheelEventInit) {
  const event = new WheelEvent("wheel", { bubbles: true, composed: true, deltaX, ...init });
  Object.defineProperty(event, "timeStamp", { value: PAGE_TIME + offset });
  target.dispatchEvent(event);
}

describe("macOS history swipe", () => {
  it("uses the edge arrow to show reversible progress and commits once on release", async () => {
    navigateHistory.mockClear();
    const bridge = mockBridge();
    using _globals = bridge.globals;
    using _frames = fakeTimers();
    using _time = vi.spyOn(Date, "now").mockReturnValue(WALL_TIME);
    using _clock = vi.spyOn(performance, "now").mockReturnValue(PAGE_TIME);
    await using screen = await render(<ForkHistorySwipeNavigation />, { router: false });
    const badge = screen.container.querySelector<HTMLElement>('[data-slot="history-swipe"]');
    expect(badge).not.toBeNull();

    wheel(screen.container, -45, 1);
    bridge.phase("begin", 0);
    wheel(screen.container, -80, 10);
    vi.advanceTimersToNextFrame();
    expect(badge?.dataset.ready).toBe("true");
    expect(badge?.dataset.direction).toBe("back");
    expect(navigateHistory).not.toHaveBeenCalled();

    wheel(screen.container, 40, 15);
    vi.advanceTimersToNextFrame();
    expect(badge?.dataset.ready).toBe("false");
    expect(badge?.style.getPropertyValue("--swipe-progress")).toBe(String(85 / 120));

    wheel(screen.container, -45, 20);
    bridge.end(-130);
    expect(badge?.dataset.phase).toBe("committed");
    expect(navigateHistory).toHaveBeenCalledExactlyOnceWith("back");
    wheel(screen.container, -200, 35);
    bridge.end(-330, 40);
    expect(navigateHistory).toHaveBeenCalledTimes(1);

    bridge.phase("begin", 65);
    wheel(screen.container, 130, 70);
    bridge.end(130, 90);
    expect(navigateHistory).toHaveBeenLastCalledWith("forward");
    expect(navigateHistory).toHaveBeenCalledTimes(2);
  });

  it.each([
    "late reversal",
    "horizontal scroller",
    "dialog",
    "vertical drift",
    "shift",
    "cancel",
    "blur",
  ] as const)("%s keeps the current thread", async (reason) => {
    navigateHistory.mockClear();
    const bridge = mockBridge();
    using _globals = bridge.globals;
    using _frames = fakeTimers();
    using _time = vi.spyOn(Date, "now").mockReturnValue(WALL_TIME);
    using _clock = vi.spyOn(performance, "now").mockReturnValue(PAGE_TIME);
    await using screen = await render(<ForkHistorySwipeNavigation />, { router: false });
    const surface = screen.container.appendChild(document.createElement("div"));
    if (reason === "horizontal scroller") {
      surface.style.cssText = "width: 100px; overflow-x: auto";
      const content = surface.appendChild(document.createElement("div"));
      content.style.cssText = "width: 800px; height: 20px";
      expect(surface.scrollWidth).toBeGreaterThan(surface.clientWidth);
    }
    if (reason === "dialog") surface.setAttribute("role", "dialog");
    bridge.phase("begin", 0);
    wheel(surface, -140, 10);
    vi.advanceTimersToNextFrame();
    if (reason === "shift") wheel(surface, -1, 15, { shiftKey: true });
    if (reason === "cancel") bridge.phase("cancel", 20);
    if (reason === "blur") window.dispatchEvent(new Event("blur"));
    bridge.end(reason === "late reversal" ? -95 : -140, 30, reason === "vertical drift" ? 90 : 0);

    expect(navigateHistory).not.toHaveBeenCalled();
    const badge = screen.container.querySelector<HTMLElement>('[data-slot="history-swipe"]');
    expect(badge?.dataset.phase).toBe(
      reason === "horizontal scroller" || reason === "dialog" ? undefined : "cancelled",
    );
  });

  it("lets a queued wheel establish ownership when release IPC arrives first", async () => {
    navigateHistory.mockClear();
    const bridge = mockBridge();
    using _globals = bridge.globals;
    using _frames = fakeTimers();
    using _time = vi.spyOn(Date, "now").mockReturnValue(WALL_TIME);
    using _clock = vi.spyOn(performance, "now").mockReturnValue(PAGE_TIME);
    await using screen = await render(<ForkHistorySwipeNavigation />, { router: false });
    bridge.phase("begin", 0);
    bridge.end(-150);
    expect(navigateHistory).not.toHaveBeenCalled();
    wheel(screen.container, -20, 20);
    expect(navigateHistory).toHaveBeenCalledExactlyOnceWith("back");

    bridge.phase("begin", 80);
    bridge.end(-150, 100);
    wheel(screen.container, -150, 115);
    vi.advanceTimersToNextFrame();
    expect(navigateHistory).toHaveBeenCalledTimes(1);
  });

  it("uses the original gesture when the native monitor is unavailable", async () => {
    navigateHistory.mockClear();
    const bridge = mockBridge(false);
    using _globals = bridge.globals;
    using _platform = vi.spyOn(navigator, "platform", "get").mockReturnValue("MacIntel");
    await using screen = await render(<ForkHistorySwipeNavigation />, { router: false });
    wheel(screen.container, -130, 10);
    bridge.chromiumScrollEnd();
    expect(navigateHistory).toHaveBeenCalledExactlyOnceWith("back");
  });
});
