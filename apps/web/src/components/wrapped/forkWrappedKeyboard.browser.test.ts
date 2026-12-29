import { describe, expect, it } from "vite-plus/test";

import { isKeyForWrappedDialog } from "./forkWrappedKeyboard";

const keys = ["Escape", "Enter", "ArrowRight", "ArrowLeft", " "];

function withFixture(html: string, run: (root: HTMLElement) => void) {
  const root = document.createElement("div");
  root.innerHTML = html;
  document.body.append(root);
  try {
    run(root);
  } finally {
    root.remove();
  }
}

function claimed(target: HTMLElement | Window, key: string): boolean {
  let result = false;
  const listener = (event: Event) => {
    result = isKeyForWrappedDialog(event as KeyboardEvent);
  };
  target.addEventListener("keydown", listener, { once: true });
  const doc = "ownerDocument" in target ? target.ownerDocument : target.document;
  target.dispatchEvent(new doc.defaultView!.KeyboardEvent("keydown", { key, bubbles: true }));
  return result;
}

describe("Wrapped key ownership", () => {
  it.each([
    '<div role="dialog" aria-modal="true"></div>',
    '<div role="alertdialog"></div>',
    '<div data-slot="sheet-popup" data-open></div>',
    '<div data-slot="command-dialog-popup" data-ending-style style="opacity:0"></div>',
  ])("leaves all shortcuts to an active layer even when focus is outside: %s", (modal) => {
    withFixture(`<button>Outside</button>${modal}`, (root) => {
      const button = root.querySelector("button")!;
      button.focus();
      for (const key of keys) expect(claimed(button, key)).toBe(true);
      expect(document.activeElement).toBe(button);
    });
  });

  it.each([
    '<div role="dialog" aria-modal="true" hidden></div>',
    '<div inert><div role="alertdialog"></div></div>',
    '<div aria-hidden="true"><div data-slot="sheet-popup" data-open></div></div>',
    '<div style="display:none"><div role="dialog" aria-modal="true"></div></div>',
    '<div role="alertdialog" style="visibility:hidden"></div>',
    '<div data-slot="sheet-popup"></div>',
  ])("does not suppress shortcuts for a retained inactive layer: %s", (modal) => {
    withFixture(`<button>Outside</button>${modal}`, (root) => {
      const button = root.querySelector("button")!;
      for (const key of keys) expect(claimed(button, key)).toBe(false);
    });
  });

  it("preserves focused non-modal dialog shortcuts and accepts a window event", () => {
    withFixture('<div role="dialog"><button>Inside</button></div>', (root) => {
      for (const key of keys) {
        expect(claimed(root.querySelector("button")!, key)).toBe(true);
        expect(claimed(window, key)).toBe(false);
      }
    });
  });

  it("uses the event owner's document rather than the top window", () => {
    withFixture('<div role="dialog" aria-modal="true"></div><iframe></iframe>', (root) => {
      const frame = root.querySelector("iframe")!;
      const frameDocument = frame.contentDocument!;
      frameDocument.body.innerHTML = "<button>Frame</button>";
      const button = frameDocument.querySelector("button")!;
      for (const key of keys) expect(claimed(button, key)).toBe(false);
      frameDocument.body.insertAdjacentHTML("beforeend", '<div role="alertdialog"></div>');
      for (const key of keys) expect(claimed(button, key)).toBe(true);
    });
  });
});
