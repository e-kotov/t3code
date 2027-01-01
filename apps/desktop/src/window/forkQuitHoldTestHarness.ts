import { vi } from "vite-plus/test";
import { makeQuitShortcutHandler } from "./QuitHold.ts";
import type { QuitHoldKeyInput } from "./QuitHold.ts";
import type { QuitShortcutHintEvent } from "@t3tools/contracts/ipc";
import type { QuitConfirmationMode } from "@t3tools/contracts/settings";

export function makeInput(overrides: Partial<QuitHoldKeyInput>): QuitHoldKeyInput {
  return {
    type: "keyDown",
    key: "q",
    code: "KeyQ",
    meta: true,
    control: false,
    alt: false,
    shift: false,
    isAutoRepeat: false,
    ...overrides,
  };
}

export function makeHarness(options?: {
  mode?: QuitConfirmationMode;
  platform?: NodeJS.Platform;
  getMode?: () => Promise<QuitConfirmationMode>;
  noNativeWatch?: boolean;
  unavailableNativeWatch?: boolean;
}) {
  const notifications: Array<QuitShortcutHintEvent> = [];
  const concealWindow = vi.fn();
  const quit = vi.fn();
  // The system sees every press and release, including the keyUps macOS never sends the app.
  const keyboard = { down: false, releases: 0, readable: true };
  const releaseUnseen = () => {
    keyboard.down = false;
    keyboard.releases += 1;
  };
  const handler = makeQuitShortcutHandler({
    platform: options?.platform ?? "darwin",
    getMode: options?.getMode ?? (() => Promise.resolve(options?.mode ?? "hold")),
    watchKeyHold: options?.noNativeWatch
      ? undefined
      : () => {
          if (options?.unavailableNativeWatch) {
            return { isStillHeld: () => false, releaseState: () => "unavailable" };
          }
          const { releases } = keyboard;
          return {
            isStillHeld: () => keyboard.readable && keyboard.down && keyboard.releases === releases,
            releaseState: () =>
              !keyboard.readable
                ? "unknown"
                : !keyboard.down && keyboard.releases !== releases
                  ? "released"
                  : "held",
          };
        },
    notify: (event) => notifications.push(event),
    concealWindow,
    quit,
  });
  const preventDefault = vi.fn();
  const send = async (input: QuitHoldKeyInput) => {
    if (input.code === "KeyQ") {
      if (input.type === "keyDown") keyboard.down = true;
      else releaseUnseen();
    }
    handler({ preventDefault }, input);
    await Promise.resolve();
    await Promise.resolve();
  };
  const holdFor = async (
    durationMs: number,
    repeatOverrides: Partial<QuitHoldKeyInput> = {},
    intervalMs = 100,
  ) => {
    for (let elapsed = 0; elapsed < durationMs; elapsed += intervalMs) {
      vi.advanceTimersByTime(intervalMs);
      await send(makeInput({ isAutoRepeat: true, ...repeatOverrides }));
    }
  };
  return {
    notifications,
    concealWindow,
    quit,
    preventDefault,
    send,
    holdFor,
    releaseUnseen,
    keyboard,
  };
}
