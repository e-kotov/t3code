import type { QuitHoldWatch } from "./QuitHold.ts";
import { makeMacKeyHoldWatch, type MacKeyboard } from "./forkMacKeyHoldWatch.ts";

// CGEventTypes.h: kCGEventSourceStateCombinedSessionState and kCGEventKeyUp.
const COMBINED_SESSION_STATE = 0;
const KEY_DOWN_EVENT = 10;
const KEY_UP_EVENT = 11;
let macKeyboard: Promise<MacKeyboard> | undefined;
let readyKeyboard: MacKeyboard | undefined;

const loadMacKeyboard = (): Promise<MacKeyboard> =>
  (macKeyboard ??= import("ffi-rs").then(({ DataType, load, open }) => {
    const library = "t3-macos-core-graphics";
    open({ library, path: "/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics" });
    return {
      isDown: (keyCode) =>
        load({
          library,
          funcName: "CGEventSourceKeyState",
          retType: DataType.Boolean,
          paramsType: [DataType.I32, DataType.I32],
          paramsValue: [COMBINED_SESSION_STATE, keyCode],
        }),
      releaseCount: () =>
        load({
          library,
          funcName: "CGEventSourceCounterForEventType",
          retType: DataType.U32,
          paramsType: [DataType.I32, DataType.I32],
          paramsValue: [COMBINED_SESSION_STATE, KEY_UP_EVENT],
        }),
      pressCount: () =>
        load({
          library,
          funcName: "CGEventSourceCounterForEventType",
          retType: DataType.U32,
          paramsType: [DataType.I32, DataType.I32],
          paramsValue: [COMBINED_SESSION_STATE, KEY_DOWN_EVENT],
        }),
    };
  }));

/** Warm up before the first shortcut so the hold snapshot is taken at the press, not later. */
export function prepareMacKeyHold(): void {
  void loadMacKeyboard().then(
    (keyboard) => {
      readyKeyboard = keyboard;
    },
    () => {},
  );
}

export function watchMacKeyHold(): QuitHoldWatch {
  return makeMacKeyHoldWatch(readyKeyboard);
}
