import type { ForkPdfOpenWithBridge } from "@t3tools/contracts/fork/forkPdfOpenWith";
import type { IpcRenderer } from "electron";

import * as Channels from "./pdfOpenWithChannels.ts";

/** Only macOS answers which apps open a PDF, so other platforms get no bridge. */
export const pdfOpenWithBridge = (
  ipcRenderer: IpcRenderer,
  platform: string,
): { forkPdfOpenWith?: ForkPdfOpenWithBridge } =>
  platform === "darwin"
    ? {
        forkPdfOpenWith: {
          listApps: () => ipcRenderer.invoke(Channels.PDF_OPEN_WITH_LIST_APPS_CHANNEL),
          open: (input) => ipcRenderer.invoke(Channels.PDF_OPEN_WITH_OPEN_CHANNEL, input),
          showCopies: () => ipcRenderer.invoke(Channels.PDF_OPEN_WITH_SHOW_COPIES_CHANNEL),
        },
      }
    : {};
