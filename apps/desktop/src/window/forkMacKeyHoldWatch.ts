import type { QuitHoldWatch } from "./QuitHold.ts";

// HIToolbox/Events.h: every key that can type a letter, in any layout, has a virtual key code up to kVK_ANSI_Grave.
const LAST_TYPING_KEY_CODE = 0x32;
// Native fallback is deliberately conservative across keyboard layouts: require all virtual keys up.
const LAST_VIRTUAL_KEY_CODE = 0x7f;

export interface MacKeyboard {
  readonly isDown: (keyCode: number) => boolean;
  readonly releaseCount: () => number;
  readonly pressCount: () => number;
}

const unavailableWatch: QuitHoldWatch = {
  isStillHeld: () => false,
  releaseState: () => "unavailable",
};

/** Continuous qualification and release are separate: unrelated key-up breaks continuity, not Q's hold. */
export function makeMacKeyHoldWatch(keyboard: MacKeyboard | undefined): QuitHoldWatch {
  if (!keyboard) return unavailableWatch;
  try {
    const releases = keyboard.releaseCount();
    const presses = keyboard.pressCount();
    const pressed = Array.from({ length: LAST_TYPING_KEY_CODE + 1 }, (_, code) => code).filter(
      keyboard.isDown,
    );
    if (
      pressed.length === 0 ||
      keyboard.releaseCount() !== releases ||
      keyboard.pressCount() !== presses
    ) {
      return unavailableWatch;
    }
    let invalid = false;
    return {
      isStillHeld: () => {
        try {
          return (
            !invalid &&
            keyboard.releaseCount() === releases &&
            pressed.every(keyboard.isDown) &&
            keyboard.releaseCount() === releases
          );
        } catch {
          return false;
        }
      },
      releaseState: () => {
        try {
          const beforeReleases = keyboard.releaseCount();
          const beforePresses = keyboard.pressCount();
          if (invalid || beforeReleases < releases || beforePresses < presses) {
            invalid = true;
            return "unavailable";
          }
          if (beforeReleases === releases) return "held";
          // A complete, stable, successful read of all virtual keys is positive release proof.
          // Any other key still down conservatively delays the fallback; a matching app keyUp is independent.
          for (let code = 0; code <= LAST_VIRTUAL_KEY_CODE; code += 1) {
            if (keyboard.isDown(code)) return "held";
          }
          if (
            keyboard.releaseCount() !== beforeReleases ||
            keyboard.pressCount() !== beforePresses
          ) {
            return "unknown";
          }
          return "released";
        } catch {
          return "unknown";
        }
      },
    };
  } catch {
    return unavailableWatch;
  }
}
