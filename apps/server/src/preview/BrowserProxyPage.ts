import { isProtectedBrowserAsset } from "@t3tools/contracts/fork/browserProxy";
import type { PreviewSessionSnapshot } from "@t3tools/contracts/preview";
import type { BrowserContext, Page } from "playwright-core";
import type { BrowserProxyContexts } from "./BrowserProxyContexts.ts";

const proxyClipboardPermissions = new WeakMap<BrowserContext, Promise<void>>();

async function prepareProxyClipboard(context: BrowserContext, proxyUrl: string | undefined) {
  if (!proxyUrl) return;
  let granted = proxyClipboardPermissions.get(context);
  if (!granted) {
    granted = context.grantPermissions(["clipboard-write"]);
    proxyClipboardPermissions.set(context, granted);
    void granted.catch(() => proxyClipboardPermissions.delete(context));
  }
  await granted;
}

export async function acquireBrowserProxyPage(input: {
  readonly contexts: Pick<BrowserProxyContexts, "pageFor">;
  readonly snapshot: PreviewSessionSnapshot;
  readonly isolationKey: string | undefined;
  readonly adopted?: Page;
  readonly desktop?: Page;
}) {
  if (input.adopted) {
    if (input.adopted.isClosed()) throw new Error("The popup closed before it opened.");
    const context = input.adopted.context();
    await prepareProxyClipboard(context, input.snapshot.proxyUrl);
    return { context, page: input.adopted };
  }
  if (input.desktop) return { context: input.desktop.context(), page: input.desktop };
  return input.contexts.pageFor(
    input.snapshot.profileId ?? "default",
    input.isolationKey,
    input.snapshot.proxyUrl,
    (context) => prepareProxyClipboard(context, input.snapshot.proxyUrl),
  );
}

export async function closeProtectedBrowserPopup(proxyUrl: string | undefined, popup: Page) {
  if (!proxyUrl || !isProtectedBrowserAsset(popup.url())) return false;
  await popup.close();
  return true;
}
