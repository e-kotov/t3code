import type { BrowserWindow } from "electron";
import type { DesktopEnvironment } from "../app/DesktopEnvironment.ts";
import {
  FORK_HISTORY_SWIPE_AVAILABLE,
  FORK_HISTORY_SWIPE_PHASE,
} from "./forkHistorySwipeChannels.ts";

type HistorySwipeEnvironment = Pick<
  DesktopEnvironment["Service"],
  "platform" | "isPackaged" | "resourcesPath" | "rootDir" | "processArch"
> & { readonly path: Pick<DesktopEnvironment["Service"]["path"], "join"> };

const LIBRARY = "t3-fork-history-swipe";
const BINARY = "libt3-history-swipe.dylib";
let libraryOpen = false;

export function bindForkHistorySwipeMonitor(
  window: BrowserWindow,
  environment: HistorySwipeEnvironment,
  onError: (cause: unknown) => void,
): void {
  if (environment.platform !== "darwin" || !window.webContents.ipc) return;
  const ready = startMonitor(window, environment).catch((cause: unknown) => {
    onError(cause);
    return false;
  });
  window.webContents.ipc.handle(FORK_HISTORY_SWIPE_AVAILABLE, () => ready);
}

async function startMonitor(
  window: BrowserWindow,
  environment: HistorySwipeEnvironment,
): Promise<boolean> {
  const ffi = await import("ffi-rs");
  if (window.isDestroyed()) return false;
  if (!libraryOpen) {
    const path = environment.isPackaged
      ? environment.path.join(environment.resourcesPath, "fork-history-swipe", BINARY)
      : environment.path.join(
          environment.rootDir,
          "native",
          "fork-history-swipe",
          "build",
          environment.processArch,
          BINARY,
        );
    ffi.open({ library: LIBRARY, path });
    libraryOpen = true;
  }

  const callbackType = ffi.funcConstructor({
    paramsType: [
      ffi.DataType.I32,
      ffi.DataType.Double,
      ffi.DataType.Double,
      ffi.DataType.Double,
      ffi.DataType.Double,
    ],
    retType: ffi.DataType.Void,
  });
  const pointer = ffi.createPointer({
    paramsType: [callbackType],
    paramsValue: [
      (phase: number, at: number, deltaX: number, travelX: number, travelY: number) => {
        if (window.isDestroyed() || window.webContents.isDestroyed()) return;
        if (phase === 1 || phase === 16) {
          window.webContents.send(FORK_HISTORY_SWIPE_PHASE, {
            kind: phase === 1 ? "begin" : "cancel",
            at,
          });
        } else if (phase === 8) {
          const zoom = window.webContents.getZoomFactor();
          window.webContents.send(FORK_HISTORY_SWIPE_PHASE, {
            kind: "end",
            at,
            deltaX: deltaX / zoom,
            travelX: travelX / zoom,
            travelY: travelY / zoom,
          });
        }
      },
    ],
  });
  const freePointer = () =>
    ffi.freePointer({
      paramsType: [callbackType],
      paramsValue: pointer,
      pointerType: ffi.PointerType.RsPointer,
    });
  try {
    const monitor = ffi.load({
      library: LIBRARY,
      funcName: "t3_start_history_swipe_monitor",
      retType: ffi.DataType.BigInt,
      paramsType: [ffi.DataType.BigInt, ffi.DataType.External],
      // ffi-rs owns the wrapper; AppKit needs the callable function address inside it.
      paramsValue: [
        window.getNativeWindowHandle().readBigUInt64LE(),
        ...ffi.unwrapPointer(pointer),
      ],
    });
    if (monitor === 0n) {
      freePointer();
      return false;
    }
    window.once("closed", () => {
      ffi.load({
        library: LIBRARY,
        funcName: "t3_stop_history_swipe_monitor",
        retType: ffi.DataType.BigInt,
        paramsType: [ffi.DataType.BigInt],
        paramsValue: [monitor],
      });
      freePointer();
    });
    return true;
  } catch (cause) {
    freePointer();
    throw cause;
  }
}
