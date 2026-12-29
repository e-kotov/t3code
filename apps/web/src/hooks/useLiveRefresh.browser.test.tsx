import { describe, expect, it, vi } from "vite-plus/test";

import { OwnerWindowContext } from "../lib/ownerWindow";
import { act, fakeTimers, render } from "../../test/render";
import { LIVE_REFRESH_MIN_INTERVAL_MS, useLiveRefresh } from "./useLiveRefresh";

function Probe(props: {
  readonly refresh: (() => boolean | void) | null;
  readonly viewKey: string;
  readonly enabled?: boolean;
  readonly intervalMs?: number | null;
  readonly refreshOnShow?: boolean;
}) {
  useLiveRefresh(props.refresh, {
    key: props.viewKey,
    enabled: props.enabled ?? true,
    ...(props.intervalMs !== undefined ? { intervalMs: props.intervalMs } : {}),
    ...(props.refreshOnShow !== undefined ? { refreshOnShow: props.refreshOnShow } : {}),
  });
  return null;
}

describe("useLiveRefresh", () => {
  it("with refreshOnShow, reads on every show unless it read within the floor", async () => {
    const refresh = vi.fn();
    // The first enable reads the clock.
    using _timers = fakeTimers({ now: 1_000_000 });
    const probe = (enabled: boolean) => (
      <Probe refresh={refresh} viewKey="show" enabled={enabled} refreshOnShow intervalMs={null} />
    );
    // A bare hook probe; nothing here navigates.
    await using screen = await render(probe(true), { router: false });
    expect(refresh).toHaveBeenCalledTimes(1);

    await screen.rerender(probe(false));
    await act(() => vi.advanceTimersByTime(LIVE_REFRESH_MIN_INTERVAL_MS - 1));
    await screen.rerender(probe(true));
    expect(refresh).toHaveBeenCalledTimes(1);

    await screen.rerender(probe(false));
    await act(() => vi.advanceTimersByTime(1));
    await screen.rerender(probe(true));
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("with intervalMs null, never refreshes on a timer", async () => {
    const periodic = vi.fn();
    const untimed = vi.fn();
    // The interaction clock starts when the first view mounts.
    using _timers = fakeTimers({ now: 1_000_000 });
    await using _screen = await render(
      <>
        <Probe refresh={periodic} viewKey="periodic" intervalMs={60_000} />
        <Probe refresh={untimed} viewKey="untimed" intervalMs={null} />
      </>,
      // A bare hook probe; nothing here navigates.
      { router: false },
    );

    // Past the default 5 minute interval, but inside the 6 minute idle cutoff.
    await act(() => vi.advanceTimersByTime(5.5 * 60_000));

    expect(periodic).toHaveBeenCalledTimes(5);
    expect(untimed).not.toHaveBeenCalled();
  });

  it("follows focus and interaction in the pop-out that shows it", async () => {
    const popout = window.open("about:blank", "", "popup,width=480,height=320");
    if (!popout) throw new Error("expected a pop-out window");
    try {
      const refresh = vi.fn();
      // The interaction clock starts when the first view mounts.
      using _timers = fakeTimers({ now: 1_000_000 });
      // A bare hook probe; nothing here navigates.
      await using _screen = await render(
        <OwnerWindowContext value={popout}>
          <Probe refresh={refresh} viewKey="popout" />
        </OwnerWindowContext>,
        { router: false },
      );

      await act(() => vi.advanceTimersByTime(LIVE_REFRESH_MIN_INTERVAL_MS));
      await act(() => void popout.dispatchEvent(new Event("focus")));
      expect(refresh).toHaveBeenCalledTimes(1);

      await act(() => vi.advanceTimersByTime(5 * 60_000 - LIVE_REFRESH_MIN_INTERVAL_MS));
      expect(refresh).toHaveBeenCalledTimes(2);
      await act(() => void popout.document.dispatchEvent(new Event("pointermove")));
      await act(() => vi.advanceTimersByTime(5 * 60_000));
      expect(refresh).toHaveBeenCalledTimes(3);

      // Work in the main window keeps the pop-out beside it refreshing.
      await act(() => void document.dispatchEvent(new Event("pointermove")));
      await act(() => vi.advanceTimersByTime(5 * 60_000));
      expect(refresh).toHaveBeenCalledTimes(4);

      await act(() => vi.advanceTimersByTime(LIVE_REFRESH_MIN_INTERVAL_MS));
      await act(() => void window.dispatchEvent(new Event("focus")));
      expect(refresh).toHaveBeenCalledTimes(5);
    } finally {
      popout.close();
    }
  });
  it("retains a shared owner listener until its final view leaves and ignores hidden views", async () => {
    const popout = window.open("about:blank", "", "popup,width=480,height=320");
    if (!popout) throw new Error("expected a pop-out window");
    try {
      using _timers = fakeTimers({ now: 2_000_000 });
      const first = vi.fn();
      const second = vi.fn();
      using add = vi.spyOn(popout.document, "addEventListener");
      using remove = vi.spyOn(popout.document, "removeEventListener");
      using visibility = vi
        .spyOn(popout.document, "visibilityState", "get")
        .mockReturnValue("visible");
      const ui = (includeFirst: boolean) => (
        <OwnerWindowContext value={popout}>
          {includeFirst ? <Probe refresh={first} viewKey="shared-first" intervalMs={null} /> : null}
          <Probe refresh={second} viewKey="shared-second" intervalMs={null} />
        </OwnerWindowContext>
      );
      await using screen = await render(ui(true), { router: false });
      expect(add.mock.calls.filter(([name]) => name === "pointermove")).toHaveLength(1);
      await screen.rerender(ui(false));
      expect(remove.mock.calls.filter(([name]) => name === "pointermove")).toHaveLength(0);

      await act(() => vi.advanceTimersByTime(7 * 60_000));
      await act(() => void popout.document.dispatchEvent(new Event("pointermove")));
      expect(first).not.toHaveBeenCalled();
      expect(second).toHaveBeenCalledTimes(1);

      visibility.mockReturnValue("hidden");
      await act(() => void popout.document.dispatchEvent(new Event("visibilitychange")));
      await act(() => vi.advanceTimersByTime(LIVE_REFRESH_MIN_INTERVAL_MS));
      await act(() => void popout.dispatchEvent(new Event("focus")));
      expect(second).toHaveBeenCalledTimes(1);

      visibility.mockReturnValue("visible");
      await act(() => void popout.document.dispatchEvent(new Event("visibilitychange")));
      expect(second).toHaveBeenCalledTimes(2);
      await screen.unmount();
      expect(remove.mock.calls.filter(([name]) => name === "pointermove")).toHaveLength(1);
      await act(() => vi.advanceTimersByTime(LIVE_REFRESH_MIN_INTERVAL_MS));
      await act(() => void popout.dispatchEvent(new Event("focus")));
      expect(second).toHaveBeenCalledTimes(2);
    } finally {
      popout.close();
    }
  });
});
