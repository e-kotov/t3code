// oxlint-disable effecttsgo/node-builtin-import -- Standalone Node test compiles a native fixture in a temporary directory.
import * as NodeAssert from "node:assert/strict";
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import * as NodeTest from "node:test";

import { bindForkHistorySwipeMonitor } from "../../apps/desktop/src/historySwipe/ForkHistorySwipeMonitor.ts";
import {
  FORK_HISTORY_SWIPE_AVAILABLE,
  FORK_HISTORY_SWIPE_PHASE,
} from "../../apps/desktop/src/historySwipe/forkHistorySwipeChannels.ts";

// oxlint-disable-next-line t3code/no-global-process-runtime -- This standalone Node smoke test needs the actual build host and runs without the workspace runtime.
const isMacOS = process.platform === "darwin";

NodeTest.test(
  "the native history swipe callback reports both directions and cancellation",
  { skip: !isMacOS && "The callback fixture builds a macOS dylib." },
  async () => {
    const resourcesPath = NodeFS.mkdtempSync(
      NodePath.join(NodeOS.tmpdir(), "t3-history-swipe-callback-"),
    );
    const directory = NodePath.join(resourcesPath, "fork-history-swipe");
    let close: (() => void) | undefined;

    try {
      NodeFS.mkdirSync(directory);
      NodeChildProcess.execFileSync("xcrun", [
        "clang",
        "-dynamiclib",
        "-Wall",
        "-Wextra",
        "-Werror",
        NodePath.join(
          import.meta.dirname,
          "../../native/fork-history-swipe/test/CallbackFixture.c",
        ),
        "-o",
        NodePath.join(directory, "libt3-history-swipe.dylib"),
      ]);

      const phases: unknown[] = [];
      let notifyReceived: () => void = () => {};
      const received = new Promise<void>((resolve) => {
        notifyReceived = resolve;
      });
      let ready: (() => Promise<boolean>) | undefined;
      const window = {
        isDestroyed: () => false,
        getNativeWindowHandle: () => {
          const handle = Buffer.alloc(8);
          handle.writeBigUInt64LE(42n);
          return handle;
        },
        once(event: string, handler: () => void) {
          NodeAssert.equal(event, "closed");
          close = handler;
        },
        webContents: {
          isDestroyed: () => false,
          getZoomFactor: () => 2,
          ipc: {
            handle(channel: string, handler: () => Promise<boolean>) {
              NodeAssert.equal(channel, FORK_HISTORY_SWIPE_AVAILABLE);
              ready = handler;
            },
          },
          send(channel: string, phase: unknown) {
            NodeAssert.equal(channel, FORK_HISTORY_SWIPE_PHASE);
            phases.push(phase);
            if (phases.length === 6) notifyReceived();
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
          path: NodePath,
          resourcesPath,
          rootDir: resourcesPath,
          processArch: "arm64",
        },
        (cause) => {
          failure = cause;
        },
      );

      NodeAssert.ok(ready);
      NodeAssert.equal(await ready(), true, String(failure));
      await received;
      NodeAssert.deepEqual(phases, [
        { kind: "begin", at: 1000 },
        { kind: "end", at: 1020, deltaX: -160, travelX: 170, travelY: 6 },
        { kind: "begin", at: 1040 },
        { kind: "end", at: 1060, deltaX: 150, travelX: 155, travelY: 5 },
        { kind: "begin", at: 1080 },
        { kind: "cancel", at: 1100 },
      ]);
      NodeAssert.ok(close);
    } finally {
      close?.();
      NodeFS.rmSync(resourcesPath, { recursive: true, force: true });
    }
  },
);
