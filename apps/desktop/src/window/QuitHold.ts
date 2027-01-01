// oxlint-disable effecttsgo/global-timers -- Synchronous before-input-event handler; key events must be timed and the watchdog scheduled outside any Effect runtime.

import type { QuitShortcutHintEvent } from "@t3tools/contracts/ipc";
import type { QuitConfirmationMode } from "@t3tools/contracts/settings";
import { resolveEventKeys } from "@t3tools/shared/keybindingMatching";

export const QUIT_HOLD_DURATION_MS = 1200;
export const QUIT_DOUBLE_PRESS_MS = 500;
// An auto-repeat keydown or the system key state proves the hold: macOS drops a letter keyUp
// while Command is down, so a release-based timer would quit anyway. Once held, quitting waits
// for the original keyUp or positive native release evidence so trailing repeats cannot reach the next app.
const QUIT_HOLD_RELEASE_GRACE_MS = 600;
// A slow repeat rate can exceed the fixed grace. Waiting for two observed
// cadences keeps the timer behind the next repeat without slowing normal rates.
const QUIT_HOLD_REPEAT_CADENCE_MULTIPLIER = 2;

export interface QuitHoldKeyInput {
  readonly type: string;
  readonly key: string;
  readonly code: string;
  readonly meta: boolean;
  readonly control: boolean;
  readonly alt: boolean;
  readonly shift: boolean;
  readonly isAutoRepeat: boolean;
}

export interface QuitHoldWatch {
  readonly isStillHeld: () => boolean;
  readonly releaseState: () => "held" | "released" | "unknown" | "unavailable";
}

export interface QuitShortcutOptions {
  readonly platform: NodeJS.Platform;
  readonly getMode: () => Promise<QuitConfirmationMode>;
  /** Independent continuous-hold qualification and positive release evidence. */
  readonly watchKeyHold?: (() => QuitHoldWatch) | undefined;
  readonly notify: (event: QuitShortcutHintEvent) => void;
  readonly concealWindow: () => void;
  readonly quit: () => void;
}

export function makeQuitShortcutHandler(
  options: QuitShortcutOptions,
): (event: { preventDefault: () => void }, input: QuitHoldKeyInput) => void {
  const modifierKey = options.platform === "darwin" ? "meta" : "control";
  let watchdog: NodeJS.Timeout | undefined;
  let holding = false;
  let mode: QuitConfirmationMode | undefined;
  let notified = false;
  let armed = false;
  let quitOnRelease = false;
  let heldSince = 0;
  let holdWatch: QuitHoldWatch | undefined;
  let heldKeyCode = "";
  let cancelledHold: { code: string; watch: QuitHoldWatch | undefined } | undefined;
  let cancelledWatchdog: NodeJS.Timeout | undefined;
  const isStillHeld = () => holdWatch?.isStillHeld() === true;
  let lastPressAt: number | undefined;
  let lastRepeatAt = 0;
  let repeatCadenceMs = 0;
  // A key release must not invalidate a pending direct-mode read; only superseding/cancelled presses do.
  let generation = 0;

  const clearWatchdog = () => {
    if (watchdog !== undefined) {
      clearTimeout(watchdog);
      watchdog = undefined;
    }
  };

  const release = (cancelPendingMode = true, keepDoublePressHint = false) => {
    if (cancelPendingMode) generation += 1;
    if (!holding && !notified) return;
    const keepHint = keepDoublePressHint && mode === "double-click" && notified;
    holding = false;
    armed = false;
    quitOnRelease = false;
    holdWatch = undefined;
    heldKeyCode = "";
    lastRepeatAt = 0;
    repeatCadenceMs = 0;
    if (keepHint) return;

    mode = undefined;
    clearWatchdog();
    if (notified) {
      notified = false;
      options.notify({ state: "up" });
    }
  };

  const clearCancelledHold = () => {
    clearTimeout(cancelledWatchdog);
    cancelledWatchdog = undefined;
    cancelledHold = undefined;
  };
  const pollCancelledRelease = () => {
    const state = cancelledHold?.watch?.releaseState();
    if (state === "released") clearCancelledHold();
    else if (state === "held" || state === "unknown") {
      cancelledWatchdog = setTimeout(pollCancelledRelease, QUIT_HOLD_RELEASE_GRACE_MS);
    }
  };
  const cancelHold = () => {
    if (holding) {
      clearCancelledHold();
      cancelledHold = { code: heldKeyCode, watch: holdWatch };
    }
    release();
    lastPressAt = undefined;
    pollCancelledRelease();
  };

  const quitNow = () => {
    release();
    lastPressAt = undefined;
    options.quit();
  };

  const quitHeldNow = () => {
    options.concealWindow();
    quitNow();
  };

  const quitAfterQuietPeriod = () => {
    clearWatchdog();
    // Other platforms use the explicit keyUp event; silence is not release evidence.
    if (!holdWatch) return;
    const quietPeriodMs = Math.max(
      QUIT_HOLD_RELEASE_GRACE_MS,
      repeatCadenceMs * QUIT_HOLD_REPEAT_CADENCE_MULTIPLIER,
    );
    watchdog = setTimeout(() => {
      const state = holdWatch?.releaseState();
      if (state === "released") quitHeldNow();
      else if (state === "held") quitAfterQuietPeriod();
      else {
        // Missing/failed native state cannot prove release. Cancel visibly and allow a retry.
        cancelHold();
      }
    }, quietPeriodMs);
  };

  const completeHold = () => {
    armed = false;
    quitOnRelease = true;
    // Keep the window visible and focused while waiting for positive release evidence.
    quitAfterQuietPeriod();
  };

  return (event, input) => {
    const key = input.key.toLowerCase();
    // A non-Latin letter falls back to its physical key, as the menu's quit accelerator does.
    // Punctuation on the Q key (Dvorak's ') does not.
    const isQ =
      /^\p{L}$/u.test(input.key) &&
      resolveEventKeys({
        key: input.key,
        code: input.code,
        metaKey: input.meta,
        ctrlKey: input.control,
        shiftKey: input.shift,
        altKey: input.alt,
      }).has("q");
    const matchesKey = (code: string) => (code ? input.code === code : isQ);
    if (cancelledHold) {
      if (input.type === "keyUp" && matchesKey(cancelledHold.code)) {
        clearCancelledHold();
        return;
      }
      if (input.type === "keyDown" && (matchesKey(cancelledHold.code) || isQ)) {
        // macOS may report repeats as fresh keydowns; a cancelled hold must not rearm.
        event.preventDefault();
        return;
      }
    }
    const sameQuitKey = matchesKey(heldKeyCode);
    if (input.type === "keyUp") {
      if (sameQuitKey) {
        if (quitOnRelease) quitHeldNow();
        else release(false, true);
      } else if (key === modifierKey) {
        if (!quitOnRelease) {
          if (holding && mode === "hold") cancelHold();
          else release(false, true);
        } else {
          quitAfterQuietPeriod();
        }
      }
      return;
    }
    if (input.type !== "keyDown") return;
    if (holding && isQ && !sameQuitKey) {
      event.preventDefault();
      return;
    }

    const modifierDown = options.platform === "darwin" ? input.meta : input.control;
    const extraModifierDown =
      (options.platform === "darwin" ? input.control : input.meta) || input.alt || input.shift;
    // Some Macs deliver repeats as ordinary keydowns.
    const isRepeat =
      modifierDown &&
      !extraModifierDown &&
      isQ &&
      (input.isAutoRepeat || (mode === "hold" && holding && isStillHeld()));
    if (isRepeat) {
      const now = performance.now();
      repeatCadenceMs = now - (lastRepeatAt === 0 ? heldSince : lastRepeatAt);
      lastRepeatAt = now;
    }
    if (quitOnRelease) {
      event.preventDefault();
      if (key === "escape" && !input.isAutoRepeat) {
        cancelHold();
        return;
      }
      if (isQ) quitAfterQuietPeriod();
      return;
    }

    if (!modifierDown || extraModifierDown || !isQ) {
      if (key === modifierKey && !extraModifierDown) return;

      // release() also runs on fresh keydown after a missing macOS keyUp.
      if (!input.isAutoRepeat) {
        if (holding && mode !== "double-click") cancelHold();
        else {
          lastPressAt = undefined;
          release();
        }
      }
      return;
    }

    event.preventDefault();

    if (isRepeat) {
      if (mode === "hold" && armed && performance.now() - heldSince >= QUIT_HOLD_DURATION_MS) {
        completeHold();
      }
      return;
    }

    const now = performance.now();
    const previousPressAt = lastPressAt;
    const previousMode = mode;
    const isDoublePress =
      previousPressAt !== undefined && now - previousPressAt <= QUIT_DOUBLE_PRESS_MS;
    lastPressAt = now;
    if (holding || notified) release();

    generation += 1;
    if (isDoublePress && previousMode === "double-click") {
      quitNow();
      return;
    }

    const pressGeneration = generation;
    holding = true;
    heldSince = now;
    heldKeyCode = input.code === "Unidentified" ? "" : input.code;
    holdWatch = options.watchKeyHold?.();
    void options.getMode().then(
      (resolvedMode) => {
        if (generation !== pressGeneration) return;
        if (resolvedMode === "direct") {
          quitNow();
          return;
        }
        if (resolvedMode === "double-click") {
          if (isDoublePress) {
            quitNow();
            return;
          }
          const remainingMs = QUIT_DOUBLE_PRESS_MS - (performance.now() - now);
          if (remainingMs <= 0) {
            release();
            return;
          }
          mode = resolvedMode;
          notified = true;
          options.notify({ state: "down", mode: resolvedMode });
          watchdog = setTimeout(release, remainingMs);
          return;
        }

        if (!holding) return;

        mode = resolvedMode;
        notified = true;
        options.notify({ state: "down", mode: resolvedMode });

        armed = true;
        const remainingMs = Math.max(0, QUIT_HOLD_DURATION_MS - (performance.now() - heldSince));
        watchdog = setTimeout(() => {
          if (isStillHeld()) completeHold();
          else watchdog = setTimeout(cancelHold, QUIT_HOLD_RELEASE_GRACE_MS);
        }, remainingMs);
      },
      () => {
        if (generation !== pressGeneration) return;
        // A failed settings read is not permission to quit with an unknown mode.
        cancelHold();
      },
    );
  };
}
