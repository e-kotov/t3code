import { describe, expect, it } from "vite-plus/test";
import { makeMacKeyHoldWatch, type MacKeyboard } from "./forkMacKeyHoldWatch.ts";

function keyboardWith(...keys: number[]) {
  const down = new Set(keys);
  let releases = 0;
  let presses = 0;
  let fail = false;
  const keyboard: MacKeyboard = {
    isDown: (code) => {
      if (fail) throw new Error("native read failed");
      return down.has(code);
    },
    releaseCount: () => releases,
    pressCount: () => presses,
  };
  return {
    keyboard,
    up: (code: number) => {
      down.delete(code);
      releases += 1;
    },
    down: (code: number) => {
      down.add(code);
      presses += 1;
    },
    fail: () => {
      fail = true;
    },
  };
}

describe("makeMacKeyHoldWatch", () => {
  it("does not confuse an unrelated release with proof that all keys are up", () => {
    // ANSI Q and another typing key plus Command; no layout-specific Q code is assumed by the watch.
    const keys = keyboardWith(0x0c, 0x00, 0x37);
    const watch = makeMacKeyHoldWatch(keys.keyboard);
    expect(watch.isStillHeld()).toBe(true);
    expect(watch.releaseState()).toBe("held");
    keys.up(0x00);
    expect(watch.isStillHeld()).toBe(false);
    expect(watch.releaseState()).toBe("held");
    keys.up(0x0c);
    expect(watch.releaseState()).toBe("held");
    keys.up(0x37);
    expect(watch.releaseState()).toBe("released");
  });

  it("returns unknown without a ready keyboard, trusted initial press or successful read", () => {
    expect(makeMacKeyHoldWatch(undefined).releaseState()).toBe("unknown");
    const empty = keyboardWith();
    const emptyWatch = makeMacKeyHoldWatch(empty.keyboard);
    empty.down(0x00);
    empty.up(0x00);
    expect(emptyWatch.isStillHeld()).toBe(false);
    expect(emptyWatch.releaseState()).toBe("unknown");
    const keys = keyboardWith(0x0c);
    const watch = makeMacKeyHoldWatch(keys.keyboard);
    keys.up(0x0c);
    keys.fail();
    expect(watch.isStillHeld()).toBe(false);
    expect(watch.releaseState()).toBe("unknown");
  });

  it("rejects a release scan when input changes during the scan", () => {
    const keys = keyboardWith(0x0c);
    let changed = false;
    let scan = false;
    const watch = makeMacKeyHoldWatch({
      ...keys.keyboard,
      isDown: (code) => {
        if (scan && code === 0x40 && !changed) {
          changed = true;
          // Press after that code was already scanned: counter changes must invalidate the scan.
          keys.down(0x0c);
        }
        return keys.keyboard.isDown(code);
      },
    });
    keys.up(0x0c);
    scan = true;
    expect(watch.releaseState()).toBe("unknown");
    expect(watch.releaseState()).toBe("held");
  });
});
