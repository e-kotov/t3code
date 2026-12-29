import { compileResolvedKeybindingsConfig } from "@t3tools/shared/keybindings";
import type { AnyRouter } from "@tanstack/react-router";
import { describe, expect, it, vi } from "vite-plus/test";

import { subscribePreviewAction, type PreviewAction } from "../components/preview/previewActionBus";
import * as chatThreadActions from "../lib/chatThreadActions";
import { isMacPlatform } from "../lib/utils";
import { isBrowserSurfaceFocused, isPreviewFocused } from "../lib/previewFocus";
import { appAtomRegistry } from "../rpc/atomRegistry";
import { primaryServerKeybindingsAtom } from "../state/server";
import * as session from "../state/session";
import { useThreadSelectionStore } from "../threadSelectionStore";
import { installChatRouteCommands } from "./chatRouteCommands";

vi.mock(import("../state/session"), { spy: true });
vi.mock(import("../lib/chatThreadActions"), { spy: true });

type Match = {
  readonly routeId: string;
  readonly pathname: string;
  readonly params?:
    | { readonly environmentId: string; readonly threadId: string }
    | { readonly draftId: string };
};

function routerAt(matches: Match[]) {
  const state = {
    matches,
    get location() {
      return { pathname: this.matches.at(-1)?.pathname ?? "/" };
    },
  };
  return {
    router: { state } as unknown as AnyRouter,
    navigate: (next: Match[]) => {
      state.matches = next;
    },
  };
}

const CHAT: Match[] = [
  { routeId: "__root__", pathname: "/" },
  { routeId: "/_chat", pathname: "/" },
];

function pressEscape(): KeyboardEvent {
  const event = new KeyboardEvent("keydown", { key: "Escape", cancelable: true, bubbles: true });
  window.dispatchEvent(event);
  return event;
}

function pressMod(key: string): KeyboardEvent {
  const mac = isMacPlatform(navigator.platform);
  const event = new KeyboardEvent("keydown", {
    key,
    metaKey: mac,
    ctrlKey: !mac,
    cancelable: true,
    bubbles: true,
  });
  document.activeElement?.dispatchEvent(event);
  return event;
}

function selectThread(threadKey: string) {
  useThreadSelectionStore.getState().clearSelection();
  useThreadSelectionStore.getState().toggleThread(threadKey);
}

describe("chat route commands", () => {
  it("stays out of the way off the chat route and under modal pages", () => {
    const { router, navigate } = routerAt([{ routeId: "__root__", pathname: "/pair" }]);
    using stack = new DisposableStack();
    stack.defer(installChatRouteCommands(router));
    stack.defer(() => useThreadSelectionStore.getState().clearSelection());
    selectThread("env:thread-1");

    expect(pressEscape().defaultPrevented).toBe(false);

    navigate([...CHAT, { routeId: "/_chat/settings", pathname: "/settings" }]);
    expect(pressEscape().defaultPrevented).toBe(false);
    expect(useThreadSelectionStore.getState().selectedThreadKeys.size).toBe(1);

    navigate(CHAT);
    expect(pressEscape().defaultPrevented).toBe(true);
  });

  it("leaves browser shortcuts to the app unless the focused right panel shows a browser", () => {
    const { router } = routerAt(CHAT);
    using stack = new DisposableStack();
    stack.defer(installChatRouteCommands(router));
    const panel = document.createElement("div");
    panel.setAttribute("data-preview-panel-mode", "inline");
    const pullRequestTab = document.createElement("button");
    panel.append(pullRequestTab);
    document.body.append(panel);
    stack.defer(() => panel.remove());
    pullRequestTab.focus();

    for (const key of ["r", "l", "=", "+", "-", "0"])
      expect(pressMod(key).defaultPrevented).toBe(false);

    const browser = document.createElement("div");
    browser.setAttribute("data-preview-view", "");
    browser.style.height = "20px";
    panel.append(browser);
    for (const key of ["r", "l", "=", "+", "-", "0"])
      expect(pressMod(key).defaultPrevented).toBe(true);
  });

  it("reads browser focus in the owning document and ignores a hidden browser or side chat", () => {
    const frame = document.body.appendChild(document.createElement("iframe"));
    using stack = new DisposableStack();
    stack.defer(() => frame.remove());
    const doc = frame.contentDocument!;
    const panel = doc.createElement("div");
    panel.dataset.previewPanelMode = "inline";
    const browser = doc.createElement("div");
    browser.dataset.previewView = "";
    const url = doc.createElement("input");
    browser.append(url);
    const header = doc.createElement("button");
    const side = doc.createElement("div");
    side.dataset.sideChatPane = "";
    const chat = doc.createElement("input");
    side.append(chat);
    const surfaces = doc.createElement("div");
    surfaces.dataset.rightPanelSurfaceContent = "";
    const diff = doc.createElement("button");
    surfaces.append(browser, side, diff);
    panel.append(header, surfaces);
    doc.body.append(panel);

    url.focus();
    expect(doc.activeElement).toBe(url);
    expect(isBrowserSurfaceFocused(doc)).toBe(true);
    expect(isPreviewFocused(doc)).toBe(true);
    expect(isBrowserSurfaceFocused(document)).toBe(false);

    chat.focus();
    expect(isBrowserSurfaceFocused(doc)).toBe(false);
    expect(isPreviewFocused(doc)).toBe(false);
    diff.focus();
    expect(isBrowserSurfaceFocused(doc)).toBe(false);
    browser.hidden = true;
    header.focus();
    expect(isBrowserSurfaceFocused(doc)).toBe(false);

    browser.hidden = false;
    browser.style.visibility = "hidden";
    expect(isBrowserSurfaceFocused(doc)).toBe(false);
    browser.style.visibility = "visible";
    expect(isBrowserSurfaceFocused(doc)).toBe(true);
    const modal = doc.createElement("div");
    modal.id = "file-preview-dialog";
    doc.body.append(modal);
    expect(isBrowserSurfaceFocused(doc)).toBe(false);
    modal.remove();

    const guest = doc.createElement("webview");
    guest.tabIndex = 0;
    doc.body.append(guest);
    guest.focus();
    expect(isBrowserSurfaceFocused(doc)).toBe(false);

    const overlay = doc.createElement("div");
    overlay.dataset.browserSurfaceOverlay = "browser-tab";
    const overlayButton = doc.createElement("button");
    overlay.append(overlayButton);
    doc.body.append(overlay);
    overlayButton.focus();
    expect(isBrowserSurfaceFocused(doc)).toBe(false);

    const slot = doc.createElement("div");
    slot.dataset.browserSurfaceSlot = "browser-tab";
    slot.dataset.browserSurfaceVisible = "";
    browser.append(slot);
    expect(isBrowserSurfaceFocused(doc)).toBe(false);
    slot.style.height = "20px";
    expect(isBrowserSurfaceFocused(doc)).toBe(true);
    panel.dataset.workspaceUnavailable = "true";
    expect(isBrowserSurfaceFocused(doc)).toBe(false);
    delete panel.dataset.workspaceUnavailable;
    slot.hidden = true;
    expect(isBrowserSurfaceFocused(doc)).toBe(false);
    slot.hidden = false;
    expect(isBrowserSurfaceFocused(doc)).toBe(true);

    const viewport = doc.createElement("div");
    viewport.dataset.previewViewport = "browser-tab";
    guest.setAttribute("data-preview-tab", "browser-tab");
    guest.style.display = "block";
    guest.style.height = "20px";
    viewport.append(guest);
    doc.body.append(viewport);
    guest.focus();
    expect(doc.activeElement).toBe(guest);
    expect(isBrowserSurfaceFocused(doc)).toBe(true);
    guest.setAttribute("data-preview-tab", "unmatched");
    expect(isBrowserSurfaceFocused(doc)).toBe(false);

    panel.remove();
    expect(isBrowserSurfaceFocused(doc)).toBe(false);
  });

  it("leaves Find unclaimed on Diff but routes it to Files and Browser on a thread", () => {
    const { router } = routerAt([
      ...CHAT,
      {
        routeId: "/_chat/$environmentId/$threadId",
        pathname: "/local/thread-1",
        params: { environmentId: "local", threadId: "thread-1" },
      },
    ]);
    using _scope = vi.spyOn(session, "readEnvironmentScope").mockReturnValue(true);
    using stack = new DisposableStack();
    stack.defer(installChatRouteCommands(router));
    const actions: PreviewAction[] = [];
    stack.defer(subscribePreviewAction((action) => actions.push(action)));
    const panel = document.createElement("div");
    panel.setAttribute("data-preview-panel-mode", "inline");
    const tab = document.createElement("button");
    tab.textContent = "Diff";
    const files = document.createElement("div");
    files.setAttribute("data-panel-find-responder", "");
    files.hidden = true;
    panel.append(tab, files);
    document.body.append(panel);
    stack.defer(() => panel.remove());
    tab.focus();

    expect(pressMod("f").defaultPrevented).toBe(false);
    expect(actions).toEqual([]);

    tab.textContent = "Files";
    files.hidden = false;
    expect(pressMod("f").defaultPrevented).toBe(true);
    expect(actions.splice(0)).toEqual(["find"]);

    files.hidden = true;
    const browser = document.createElement("div");
    browser.setAttribute("data-preview-view", "");
    browser.style.height = "20px";
    browser.tabIndex = 0;
    panel.append(browser);
    browser.focus();

    expect(pressMod("f").defaultPrevented).toBe(true);
    expect(actions).toEqual(["find"]);
  });

  it("runs New Local bindings conditioned on draftThreadRoute only on a draft", () => {
    const { router, navigate } = routerAt([
      ...CHAT,
      { routeId: "/_chat/draft/$draftId", pathname: "/draft/d1", params: { draftId: "d1" } },
    ]);
    const keybindings = compileResolvedKeybindingsConfig([
      { key: "mod+j", command: "chat.newLocal", when: "draftThreadRoute" },
    ]);
    const get = appAtomRegistry.get.bind(appAtomRegistry);
    using _keybindings = vi
      .spyOn(appAtomRegistry, "get")
      .mockImplementation(((atom: Parameters<typeof get>[0]) =>
        atom === primaryServerKeybindingsAtom ? keybindings : get(atom)) as typeof get);
    using startNewThread = vi
      .spyOn(chatThreadActions, "startNewThreadFromContext")
      .mockResolvedValue(true);
    using stack = new DisposableStack();
    stack.defer(installChatRouteCommands(router));
    (document.activeElement as HTMLElement | null)?.blur();

    expect(pressMod("j").defaultPrevented).toBe(true);
    expect(startNewThread).toHaveBeenCalledOnce();

    navigate([
      ...CHAT,
      {
        routeId: "/_chat/$environmentId/$threadId",
        pathname: "/local/thread-1",
        params: { environmentId: "local", threadId: "thread-1" },
      },
    ]);
    expect(pressMod("j").defaultPrevented).toBe(false);
    expect(startNewThread).toHaveBeenCalledOnce();
  });
});
