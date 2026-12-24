import type { DesktopBridge } from "@t3tools/contracts/ipc";
import type { IpcRenderer, IpcRendererEvent } from "electron";
import {
  FORK_HISTORY_SWIPE_AVAILABLE,
  FORK_HISTORY_SWIPE_PHASE,
} from "./forkHistorySwipeChannels.ts";

export function forkHistorySwipePreload(
  ipcRenderer: IpcRenderer,
  platform: string,
): Pick<DesktopBridge, "forkHistorySwipe"> {
  if (platform !== "darwin") return {};
  return {
    forkHistorySwipe: {
      isAvailable: () =>
        ipcRenderer.invoke(FORK_HISTORY_SWIPE_AVAILABLE).then((value: unknown) => value === true),
      subscribe: (listener) => {
        const receive = (_event: IpcRendererEvent, phase: Parameters<typeof listener>[0]) =>
          listener(phase);
        ipcRenderer.on(FORK_HISTORY_SWIPE_PHASE, receive);
        return () => ipcRenderer.removeListener(FORK_HISTORY_SWIPE_PHASE, receive);
      },
    },
  };
}
