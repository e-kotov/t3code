import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { test } from "node:test";

import { bindForkHistorySwipeMonitor } from "../../apps/desktop/src/historySwipe/ForkHistorySwipeMonitor.ts";
import {
  FORK_HISTORY_SWIPE_AVAILABLE,
  FORK_HISTORY_SWIPE_PHASE,
} from "../../apps/desktop/src/historySwipe/forkHistorySwipeChannels.ts";

test(
  "the native history swipe callback reports both directions and cancellation",
  { skip: process.platform !== "darwin" && "The callback fixture builds a macOS dylib." },
  async () => {
    const resourcesPath = mkdtempSync(path.join(tmpdir(), "t3-history-swipe-callback-"));
    const directory = path.join(resourcesPath, "fork-history-swipe");
    let close: (() => void) | undefined;

    try {
      mkdirSync(directory);
      execFileSync("xcrun", [
        "clang",
        "-dynamiclib",
        "-Wall",
        "-Wextra",
        "-Werror",
        path.join(import.meta.dirname, "../../native/fork-history-swipe/test/CallbackFixture.c"),
        "-o",
        path.join(directory, "libt3-history-swipe.dylib"),
      ]);

      const phases: unknown[] = [];
      const received = Promise.withResolvers<void>();
      let ready: (() => Promise<boolean>) | undefined;
      const window = {
        isDestroyed: () => false,
        getNativeWindowHandle: () => {
          const handle = Buffer.alloc(8);
          handle.writeBigUInt64LE(42n);
          return handle;
        },
        once(event: string, handler: () => void) {
          assert.equal(event, "closed");
          close = handler;
        },
        webContents: {
          isDestroyed: () => false,
          getZoomFactor: () => 2,
          ipc: {
            handle(channel: string, handler: () => Promise<boolean>) {
              assert.equal(channel, FORK_HISTORY_SWIPE_AVAILABLE);
              ready = handler;
            },
          },
          send(channel: string, phase: unknown) {
            assert.equal(channel, FORK_HISTORY_SWIPE_PHASE);
            phases.push(phase);
            if (phases.length === 6) received.resolve();
          },
        },
      };
      type MonitorArguments = Parameters<typeof bindForkHistorySwipeMonitor>;
      let failure: unknown;
      bindForkHistorySwipeMonitor(
        window as unknown as MonitorArguments[0],
        {
          platform: "darwin",
          isPackaged: true,
          path,
          resourcesPath,
        } as MonitorArguments[1],
        (cause) => {
          failure = cause;
        },
      );

      assert.ok(ready);
      assert.equal(await ready(), true, String(failure));
      await received.promise;
      assert.deepEqual(phases, [
        { kind: "begin", at: 1000 },
        { kind: "end", at: 1020, deltaX: -160, travelX: 170, travelY: 6 },
        { kind: "begin", at: 1040 },
        { kind: "end", at: 1060, deltaX: 150, travelX: 155, travelY: 5 },
        { kind: "begin", at: 1080 },
        { kind: "cancel", at: 1100 },
      ]);
      assert.ok(close);
    } finally {
      close?.();
      rmSync(resourcesPath, { recursive: true, force: true });
    }
  },
);
