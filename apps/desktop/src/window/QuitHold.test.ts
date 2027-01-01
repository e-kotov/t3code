import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { QUIT_DOUBLE_PRESS_MS, QUIT_HOLD_DURATION_MS } from "./QuitHold.ts";
import type { QuitConfirmationMode } from "@t3tools/contracts/settings";
import { makeHarness, makeInput } from "./forkQuitHoldTestHarness.ts";

describe("makeQuitShortcutHandler", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("does not count unrelated presses as a double press after a clock correction", async () => {
    const harness = makeHarness({ mode: "double-click" });
    vi.setSystemTime(120_000);
    await harness.send(makeInput({}));
    await harness.send(makeInput({ type: "keyUp" }));
    vi.advanceTimersByTime(QUIT_DOUBLE_PRESS_MS + 100);
    vi.setSystemTime(60_000);
    await harness.send(makeInput({}));
    expect(harness.quit).not.toHaveBeenCalled();

    await harness.send(makeInput({ type: "keyUp" }));
    vi.advanceTimersByTime(100);
    await harness.send(makeInput({}));
    expect(harness.quit).toHaveBeenCalledTimes(1);
  });

  it("honors direct mode when the key is released before its mode read settles", async () => {
    let resolveMode: ((mode: QuitConfirmationMode) => void) | undefined;
    const harness = makeHarness({
      getMode: () =>
        new Promise((resolve) => {
          resolveMode = resolve;
        }),
    });
    await harness.send(makeInput({}));
    await harness.send(makeInput({ type: "keyUp" }));

    resolveMode?.("direct");
    await Promise.resolve();
    await Promise.resolve();

    expect(harness.quit).toHaveBeenCalledTimes(1);
    expect(harness.notifications).toEqual([]);
  });

  it("does not arm hold mode after a released key's mode read settles", async () => {
    let resolveMode: ((mode: QuitConfirmationMode) => void) | undefined;
    const harness = makeHarness({
      getMode: () =>
        new Promise((resolve) => {
          resolveMode = resolve;
        }),
    });
    await harness.send(makeInput({}));
    await harness.send(makeInput({ type: "keyUp" }));

    resolveMode?.("hold");
    await Promise.resolve();
    await Promise.resolve();

    expect(harness.quit).not.toHaveBeenCalled();
    expect(harness.notifications).toEqual([]);
  });

  it("does not quit on a quick second press in hold mode", async () => {
    const harness = makeHarness({ mode: "hold" });
    await harness.send(makeInput({}));
    await harness.send(makeInput({ type: "keyUp" }));
    vi.advanceTimersByTime(QUIT_DOUBLE_PRESS_MS - 100);
    await harness.send(makeInput({}));
    await harness.send(makeInput({ type: "keyUp" }));

    expect(harness.quit).not.toHaveBeenCalled();
  });

  it.each([
    [1300, true, true],
    [1150, true, false],
    [1300, false, false],
  ] as const)(
    "counts the physical hold of %i ms with delayed settings and native proof %s",
    async (durationMs, nativeProof, shouldQuit) => {
      let resolveMode: ((mode: QuitConfirmationMode) => void) | undefined;
      const harness = makeHarness({
        getMode: () =>
          new Promise((resolve) => {
            resolveMode = resolve;
          }),
      });
      await harness.send(makeInput({}));
      await vi.advanceTimersByTimeAsync(300);
      resolveMode?.("hold");
      await Promise.resolve();
      if (!nativeProof) harness.releaseUnseen();
      await vi.advanceTimersByTimeAsync(durationMs - 300);
      expect(harness.concealWindow).not.toHaveBeenCalled();
      expect(harness.quit).not.toHaveBeenCalled();
      await harness.send(makeInput({ type: "keyUp" }));
      expect(harness.concealWindow).toHaveBeenCalledTimes(shouldQuit ? 1 : 0);
      expect(harness.quit).toHaveBeenCalledTimes(shouldQuit ? 1 : 0);
    },
  );

  it("quits after a full hold when macOS sends no key repeats", async () => {
    const harness = makeHarness({ mode: "hold" });
    await harness.send(makeInput({}));
    await vi.advanceTimersByTimeAsync(QUIT_HOLD_DURATION_MS * 3);
    await harness.send(makeInput({ type: "keyUp" }));
    await harness.send(makeInput({ type: "keyUp", key: "Meta", code: "MetaLeft", meta: false }));
    await vi.advanceTimersByTimeAsync(QUIT_HOLD_DURATION_MS);

    expect(harness.quit).toHaveBeenCalledTimes(1);
  });

  it("quits after a full hold when macOS does not flag the key repeats", async () => {
    const harness = makeHarness({ mode: "hold" });
    await harness.send(makeInput({}));
    await harness.holdFor(QUIT_HOLD_DURATION_MS + 200, { isAutoRepeat: false });
    await harness.send(makeInput({ type: "keyUp" }));

    expect(harness.quit).toHaveBeenCalledTimes(1);
  });

  it("does not quit after quick presses whose releases macOS drops", async () => {
    const harness = makeHarness({ mode: "hold" });
    for (let press = 0; press < 20; press += 1) {
      await harness.send(makeInput({}));
      await vi.advanceTimersByTimeAsync(50);
      harness.releaseUnseen();
      await vi.advanceTimersByTimeAsync(50);
    }
    await vi.advanceTimersByTimeAsync(QUIT_HOLD_DURATION_MS * 3);

    expect(harness.concealWindow).not.toHaveBeenCalled();
    expect(harness.quit).not.toHaveBeenCalled();
  });

  it("quits immediately on a quick second press in double-click mode", async () => {
    const harness = makeHarness({ mode: "double-click" });
    await harness.send(makeInput({}));
    await harness.send(makeInput({ type: "keyUp" }));
    vi.advanceTimersByTime(QUIT_DOUBLE_PRESS_MS - 100);
    await harness.send(makeInput({}));

    expect(harness.quit).toHaveBeenCalledTimes(1);
    expect(harness.notifications).toEqual([
      { state: "down", mode: "double-click" },
      { state: "up" },
    ]);
  });

  it.each(["direct", "double-click"] as const)(
    "quits on a quick second press once a pending %s mode read resolves",
    async (mode) => {
      const resolvers: Array<(mode: QuitConfirmationMode) => void> = [];
      const harness = makeHarness({
        getMode: () => new Promise((resolve) => resolvers.push(resolve)),
      });
      await harness.send(makeInput({}));
      await harness.send(makeInput({ type: "keyUp" }));
      vi.advanceTimersByTime(QUIT_DOUBLE_PRESS_MS - 100);
      await harness.send(makeInput({}));
      await harness.send(makeInput({ type: "keyUp" }));

      expect(harness.quit).not.toHaveBeenCalled();

      resolvers[0]?.(mode);
      await Promise.resolve();
      await Promise.resolve();
      expect(harness.quit).not.toHaveBeenCalled();

      resolvers[1]?.(mode);
      await Promise.resolve();
      await Promise.resolve();

      expect(harness.quit).toHaveBeenCalledTimes(1);
      expect(harness.notifications).toEqual([]);
    },
  );

  it("discards a stale mode resolution from a superseded press", async () => {
    const resolvers: Array<(mode: QuitConfirmationMode) => void> = [];
    const harness = makeHarness({
      getMode: () => new Promise((resolve) => resolvers.push(resolve)),
    });
    await harness.send(makeInput({}));
    await harness.send(makeInput({ type: "keyUp" }));
    vi.advanceTimersByTime(QUIT_DOUBLE_PRESS_MS + 100);
    await harness.send(makeInput({}));
    expect(resolvers).toHaveLength(2);

    resolvers[0]?.("direct");
    await Promise.resolve();
    await Promise.resolve();
    expect(harness.quit).not.toHaveBeenCalled();

    resolvers[1]?.("hold");
    await harness.holdFor(QUIT_HOLD_DURATION_MS + 200);
    await harness.send(makeInput({ type: "keyUp" }));
    expect(harness.quit).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["й", "KeyQ", true],
    ["q", "KeyA", true],
    ["a", "KeyQ", false],
    ["'", "KeyQ", false],
  ] as const)(
    "holds Ctrl+%s (%s) by its layout letter, then its physical key",
    async (key, code, holds) => {
      const harness = makeHarness({ platform: "linux" });
      await harness.send(makeInput({ key, code, meta: false, control: true }));

      expect(harness.preventDefault).toHaveBeenCalledTimes(holds ? 1 : 0);
      expect(harness.notifications).toEqual(holds ? [{ state: "down", mode: "hold" }] : []);
    },
  );

  it.each(["darwin", "linux"] as const)(
    "ignores %s quit chords when the other primary modifier is held",
    async (platform) => {
      const harness = makeHarness({ platform, mode: "direct" });
      await harness.send(makeInput({ meta: true, control: true }));

      expect(harness.preventDefault).not.toHaveBeenCalled();
      expect(harness.quit).not.toHaveBeenCalled();
      expect(harness.notifications).toEqual([]);
    },
  );
});
