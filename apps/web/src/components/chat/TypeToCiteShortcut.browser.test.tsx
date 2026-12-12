import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import { expect, it, vi } from "vite-plus/test";

import { render } from "../../../test/render";
import type { ChatComposerHandle } from "./ChatComposer";
import { shouldTypeToFocusComposer } from "./composerFocusRedirect";
import { registerActiveCite } from "./forkCitationInputRouting";
import { useChatShortcuts } from "./useChatShortcuts";

vi.mock(import("~/hooks/useSettings"), async (importOriginal) => ({
  ...(await importOriginal()),
  getClientSettings: () => ({ ...DEFAULT_CLIENT_SETTINGS, typingWithSelection: "cite" }),
}));

const shortcutContext = {
  terminalFocus: false,
  terminalOpen: false,
  previewFocus: false,
  previewOpen: false,
  isWeb: true,
  isDesktop: false,
  modelPickerOpen: false,
};

function Chat(props: {
  composerKeys: string[];
  stops?: string[];
  inputOwner?: "terminalFocus" | "modelPickerOpen";
}) {
  useChatShortcuts({
    enabled: true,
    keybindings: [
      {
        command: "thread.stop",
        shortcut: {
          key: "a",
          metaKey: false,
          ctrlKey: false,
          shiftKey: false,
          altKey: false,
          modKey: false,
        },
      },
    ],
    scriptKeybindings: [],
    getShortcutContext: () => shortcutContext,
    threadFindActive: false,
    // Type-to-focus only calls insertTextAtEnd, so the stand-in composer implements just that.
    composerRef: {
      current: {
        isModelPickerOpen: () => props.inputOwner === "modelPickerOpen",
        insertTextAtEnd: (key: string) => {
          props.composerKeys.push(key);
          return true;
        },
      } as Partial<ChatComposerHandle> as ChatComposerHandle,
    },
    branchToolbarRef: { current: null },
    closeThreadFind: () => {},
    commands: { "thread.stop": () => void props.stops?.push("stop") },
    fallback: () => undefined,
  });
  return null;
}

// router: false because the chat shortcuts and the launcher stand-in never navigate.
const options = { router: false } as const;

it("does not resolve a shortcut after citation input consumes its key", async () => {
  const composerKeys: string[] = [];
  const stops: string[] = [];
  await using _screen = await render(<Chat composerKeys={composerKeys} stops={stops} />, options);
  using _toolbar = {
    [Symbol.dispose]: registerActiveCite(() => {
      return { source: document.body, viewport: document.body, range: document.createRange() };
    }),
  };
  const event = new KeyboardEvent("keydown", { key: "a", bubbles: true, cancelable: true });
  document.body.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(true);
  expect(stops).toEqual([]);
  expect(composerKeys).toEqual([]);
});

it.each(["terminalFocus", "modelPickerOpen"] as const)(
  "does not route citation input while %s owns typing",
  async (inputOwner) => {
    const composerKeys: string[] = [];
    await using _screen = await render(
      <Chat composerKeys={composerKeys} inputOwner={inputOwner} />,
      options,
    );
    const cite = vi.fn(() => ({
      source: document.body,
      viewport: document.body,
      range: document.createRange(),
    }));
    using _toolbar = { [Symbol.dispose]: registerActiveCite(cite) };
    const target = document.createElement("div");
    target.tabIndex = 0;
    if (inputOwner === "terminalFocus") target.dataset.terminalOwner = "drawer";
    document.body.append(target);
    try {
      target.focus();
      const event = new KeyboardEvent("keydown", { key: "x", bubbles: true, cancelable: true });
      target.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
    } finally {
      target.remove();
    }
    expect(cite).not.toHaveBeenCalled();
    expect(composerKeys).toEqual([]);
  },
);

it("routes citation typing to its own window and never forwards secret input", () => {
  const iframe = document.createElement("iframe");
  document.body.append(iframe);
  const doc = iframe.contentDocument!;
  const mainCite = vi.fn(() => null);
  const childCite = vi.fn(() => ({
    source: doc.body,
    viewport: doc.body,
    range: doc.createRange(),
  }));
  using _main = { [Symbol.dispose]: registerActiveCite(mainCite) };
  using _child = { [Symbol.dispose]: registerActiveCite(childCite, doc) };
  const secret = doc.createElement("div");
  secret.dataset.v2ItemType = "secret_request";
  doc.body.append(secret);
  const fallback: boolean[] = [];
  doc.addEventListener("keydown", (event) => fallback.push(shouldTypeToFocusComposer(event)));
  try {
    secret.dispatchEvent(new KeyboardEvent("keydown", { key: "x", bubbles: true }));
    expect(fallback).toEqual([false]);
    expect(childCite).not.toHaveBeenCalled();
    const event = new KeyboardEvent("keydown", { key: "y", bubbles: true, cancelable: true });
    doc.body.dispatchEvent(event);
    expect(fallback).toEqual([false, false]);
    expect(event.defaultPrevented).toBe(true);
    expect(childCite).toHaveBeenCalledExactlyOnceWith("y");
    expect(mainCite).not.toHaveBeenCalled();
  } finally {
    iframe.remove();
  }
});
