import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { QUIT_HOLD_DURATION_MS } from "./QuitHold.ts";
import { makeHarness, makeInput } from "./forkQuitHoldTestHarness.ts";

describe("fork Hold-mode release safety", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });
  it("does not quit on unrelated native key release while the original shortcut stays held", async () => {
    const harness = makeHarness({ mode: "hold" });
    await harness.send(makeInput({}));
    await vi.advanceTimersByTimeAsync(QUIT_HOLD_DURATION_MS + 150);
    // Any session key-up invalidates continuous proof, but Q itself is still down.
    harness.keyboard.releases += 1;
    await vi.advanceTimersByTimeAsync(2400);
    expect(harness.quit).not.toHaveBeenCalled();
    expect(harness.concealWindow).not.toHaveBeenCalled();
    await harness.send(makeInput({ type: "keyUp", key: "q", code: "KeyA" }));
    expect(harness.quit).not.toHaveBeenCalled();
    harness.releaseUnseen();
    await vi.advanceTimersByTimeAsync(600);
    expect(harness.quit).toHaveBeenCalledTimes(1);
    expect(harness.concealWindow).toHaveBeenCalledTimes(1);
  });

  it("waits through slow repeats and quits only with native release evidence", async () => {
    const harness = makeHarness({ mode: "hold" });
    await harness.send(makeInput({}));
    await vi.advanceTimersByTimeAsync(QUIT_HOLD_DURATION_MS);
    await harness.send(makeInput({ isAutoRepeat: true }));
    await vi.advanceTimersByTimeAsync(800);
    await harness.send(makeInput({ isAutoRepeat: true }));
    harness.releaseUnseen();
    await vi.advanceTimersByTimeAsync(1400);
    expect(harness.quit).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(harness.quit).toHaveBeenCalledTimes(1);
  });

  it("cancels visibly on unknown native release state, without a late ghost quit", async () => {
    const harness = makeHarness({ mode: "hold" });
    await harness.send(makeInput({}));
    await vi.advanceTimersByTimeAsync(QUIT_HOLD_DURATION_MS + 100);
    harness.keyboard.readable = false;
    await vi.advanceTimersByTimeAsync(1200);
    expect(harness.quit).not.toHaveBeenCalled();
    expect(harness.concealWindow).not.toHaveBeenCalled();
    expect(harness.notifications.at(-1)).toEqual({ state: "up" });
    await harness.holdFor(QUIT_HOLD_DURATION_MS * 2, { isAutoRepeat: false });
    expect(harness.quit).not.toHaveBeenCalled();
    // macOS may lose the app's keyUp; recovered native proof must clear the cancelled latch.
    harness.releaseUnseen();
    harness.keyboard.readable = true;
    await vi.advanceTimersByTimeAsync(600);
    expect(harness.quit).not.toHaveBeenCalled();
    await harness.send(makeInput({}));
    await vi.advanceTimersByTimeAsync(QUIT_HOLD_DURATION_MS);
    await harness.send(makeInput({ type: "keyUp" }));
    expect(harness.quit).toHaveBeenCalledTimes(1);
  });

  it("does not poll a permanently unavailable watch or rearm its cancelled hold", async () => {
    const harness = makeHarness({ mode: "hold", unavailableNativeWatch: true });
    await harness.send(makeInput({}));
    await harness.holdFor(QUIT_HOLD_DURATION_MS + 100);
    await vi.advanceTimersByTimeAsync(1200);
    expect(harness.notifications.at(-1)).toEqual({ state: "up" });
    expect(vi.getTimerCount()).toBe(0);
    await harness.holdFor(QUIT_HOLD_DURATION_MS * 2, { isAutoRepeat: false });
    await harness.send(makeInput({ type: "keyUp" }));
    expect(harness.quit).not.toHaveBeenCalled();
    expect(harness.concealWindow).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("does not use silence as release proof without a native watcher", async () => {
    const harness = makeHarness({ platform: "linux", noNativeWatch: true });
    const ctrl = { meta: false, control: true };
    await harness.send(makeInput(ctrl));
    await harness.holdFor(QUIT_HOLD_DURATION_MS + 200, ctrl);
    await vi.advanceTimersByTimeAsync(2400);
    expect(harness.quit).not.toHaveBeenCalled();
    expect(harness.concealWindow).not.toHaveBeenCalled();
    await harness.send(makeInput({ ...ctrl, type: "keyUp" }));
    expect(harness.quit).toHaveBeenCalledTimes(1);
  });

  it("allows Escape to cancel an armed release wait without hiding or quitting", async () => {
    const harness = makeHarness({ mode: "hold" });
    await harness.send(makeInput({}));
    await vi.advanceTimersByTimeAsync(QUIT_HOLD_DURATION_MS);
    await harness.send(makeInput({ key: "Escape", code: "Escape" }));
    // Ordinary macOS repeats must not become a fresh hold after cancellation.
    await harness.holdFor(QUIT_HOLD_DURATION_MS * 2, { isAutoRepeat: false });
    harness.preventDefault.mockClear();
    await harness.send(makeInput({ key: "a", code: "KeyA", meta: false }));
    expect(harness.preventDefault).not.toHaveBeenCalled();
    await harness.send(makeInput({ type: "keyUp" }));
    await vi.advanceTimersByTimeAsync(2400);
    expect(harness.quit).not.toHaveBeenCalled();
    expect(harness.concealWindow).not.toHaveBeenCalled();
    expect(harness.notifications.at(-1)).toEqual({ state: "up" });
  });

  it("does not quit when the confirmation mode cannot be read", async () => {
    const harness = makeHarness({ getMode: () => Promise.reject(new Error("unavailable")) });
    await harness.send(makeInput({}));
    await vi.advanceTimersByTimeAsync(QUIT_HOLD_DURATION_MS * 3);
    await harness.send(makeInput({ type: "keyUp" }));
    expect(harness.quit).not.toHaveBeenCalled();
    expect(harness.concealWindow).not.toHaveBeenCalled();
  });

  it("cannot qualify or release a hold using a different physical Q key", async () => {
    const harness = makeHarness({ platform: "linux", noNativeWatch: true });
    const ctrl = { meta: false, control: true };
    await harness.send(makeInput(ctrl));
    await vi.advanceTimersByTimeAsync(QUIT_HOLD_DURATION_MS);
    await harness.send(makeInput({ ...ctrl, code: "KeyA", isAutoRepeat: true }));
    await harness.send(makeInput({ ...ctrl, type: "keyUp", code: "KeyA" }));
    expect(harness.quit).not.toHaveBeenCalled();
    await harness.send(makeInput({ ...ctrl, isAutoRepeat: true }));
    await harness.send(makeInput({ ...ctrl, type: "keyUp", code: "Unidentified" }));
    expect(harness.quit).not.toHaveBeenCalled();
    await harness.send(makeInput({ ...ctrl, type: "keyUp" }));
    expect(harness.quit).toHaveBeenCalledTimes(1);
  });

  it.each(["Escape", "Meta"] as const)(
    "cancels a pre-threshold hold on %s without rearming on ordinary repeats",
    async (key) => {
      const harness = makeHarness({ mode: "hold" });
      await harness.send(makeInput({}));
      await vi.advanceTimersByTimeAsync(500);
      await harness.send(
        makeInput({
          key,
          code: key === "Meta" ? "MetaLeft" : "Escape",
          type: key === "Meta" ? "keyUp" : "keyDown",
          meta: key !== "Meta",
        }),
      );
      await harness.holdFor(QUIT_HOLD_DURATION_MS * 2, { isAutoRepeat: false });
      await harness.send(makeInput({ type: "keyUp" }));
      expect(harness.quit).not.toHaveBeenCalled();
      expect(harness.concealWindow).not.toHaveBeenCalled();
      await harness.send(makeInput({}));
      await vi.advanceTimersByTimeAsync(QUIT_HOLD_DURATION_MS);
      await harness.send(makeInput({ type: "keyUp" }));
      expect(harness.quit).toHaveBeenCalledTimes(1);
    },
  );

  it("does not rearm on unflagged repeats after the native continuity timeout", async () => {
    const harness = makeHarness({ mode: "hold" });
    await harness.send(makeInput({}));
    harness.keyboard.releases += 1;
    await vi.advanceTimersByTimeAsync(QUIT_HOLD_DURATION_MS + 600);
    await harness.holdFor(QUIT_HOLD_DURATION_MS * 2, { isAutoRepeat: false });
    await harness.send(makeInput({ type: "keyUp" }));
    expect(harness.quit).not.toHaveBeenCalled();
    expect(harness.concealWindow).not.toHaveBeenCalled();
  });

  it("retries after a cancelled hold only once native release is positively observed", async () => {
    const harness = makeHarness({ mode: "hold" });
    await harness.send(makeInput({}));
    await vi.advanceTimersByTimeAsync(QUIT_HOLD_DURATION_MS);
    await harness.send(makeInput({ key: "Escape", code: "Escape" }));
    await harness.holdFor(QUIT_HOLD_DURATION_MS * 2, { isAutoRepeat: false });
    harness.releaseUnseen();
    await vi.advanceTimersByTimeAsync(600);
    expect(harness.quit).not.toHaveBeenCalled();
    await harness.send(makeInput({}));
    await vi.advanceTimersByTimeAsync(QUIT_HOLD_DURATION_MS);
    await harness.send(makeInput({ type: "keyUp" }));
    expect(harness.quit).toHaveBeenCalledTimes(1);
  });
});
