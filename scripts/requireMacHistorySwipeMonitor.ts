import type { DesktopBridge } from "@t3tools/contracts";
import type { Page } from "playwright-core";

export async function requireMacHistorySwipeMonitor(page: Page): Promise<void> {
  const available = await page.evaluate(() => {
    const { desktopBridge } = window as Window & { desktopBridge?: DesktopBridge };
    return desktopBridge?.forkHistorySwipe?.isAvailable();
  });
  if (available !== true) {
    throw new Error("The packaged app could not register its macOS history swipe monitor.");
  }
}
