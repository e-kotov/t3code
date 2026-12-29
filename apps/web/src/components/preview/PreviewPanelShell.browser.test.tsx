import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { describe, expect, it, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";

import stylesheet from "~/index.css?inline";
import { act, render, type Screen, stubGlobal } from "../../../test/render";
import { PreviewPanelShell } from "./PreviewPanelShell";

function Workspace(props: {
  open: boolean;
  present?: boolean;
  children?: ReactNode;
  restoreFocusOnUnmount?: (origin: HTMLElement | null) => HTMLElement | null;
}) {
  return (
    <div>
      <div data-workspace-area="composer">
        <input aria-label="Message New thread" />
      </div>
      <button type="button" aria-label="Toggle right panel" data-right-panel-toggle />
      {(props.present ?? true) ? (
        <PreviewPanelShell
          mode="inline"
          open={props.open}
          {...(props.restoreFocusOnUnmount
            ? { restoreFocusOnUnmount: props.restoreFocusOnUnmount }
            : {})}
        >
          {props.children ?? <div role="region" aria-label="Open a surface" tabIndex={-1} />}
        </PreviewPanelShell>
      ) : null}
    </div>
  );
}

// Mirrors rightPanel.toggle from the composer: the panel opens and the shortcut focuses its content.
async function openPanelFromComposer(screen: Screen) {
  await userEvent.click(screen.getByRole("textbox", { name: "Message New thread" }));
  await screen.rerender(<Workspace open />);
  await act(() => screen.getByRole("region", { name: "Open a surface" }).element().focus());
}

describe("PreviewPanelShell focus", () => {
  it("returns focus to the composer when a panel opened from it collapses", async () => {
    await using screen = await render(<Workspace open={false} />);
    await openPanelFromComposer(screen);

    await screen.rerender(<Workspace open={false} />);

    await expect.element(screen.getByRole("textbox", { name: "Message New thread" })).toHaveFocus();
  });

  it("restores a popped-out owner's origin on collapse and unmount", async () => {
    const frame = document.createElement("iframe");
    document.body.append(frame);
    const doc = frame.contentDocument!;
    const portal = (open: boolean, present = true) =>
      createPortal(<Workspace open={open} present={present} />, doc.body);
    try {
      await using screen = await render(portal(false));
      const origin = doc.querySelector<HTMLInputElement>("input")!;
      const surface = () => doc.querySelector<HTMLElement>('[role="region"]')!;
      for (const present of [true, false]) {
        await act(() => origin.focus());
        await screen.rerender(portal(true));
        await act(() => surface().focus());
        expect(doc.activeElement).toBe(surface());
        await screen.rerender(portal(false, present));
        await vi.waitFor(() => expect(doc.activeElement).toBe(origin));
      }
    } finally {
      frame.remove();
    }
  });

  it("recognizes the pressed toggle in a popped-out owner before collapse", async () => {
    const frame = document.createElement("iframe");
    document.body.append(frame);
    const doc = frame.contentDocument!;
    const portal = (open: boolean) => createPortal(<Workspace open={open} />, doc.body);
    try {
      await using screen = await render(portal(false));
      const origin = doc.querySelector<HTMLInputElement>("input")!;
      const toggle = doc.querySelector<HTMLButtonElement>("[data-right-panel-toggle]")!;
      await act(() => origin.focus());
      await screen.rerender(portal(true));
      await act(() => doc.querySelector<HTMLElement>('[role="region"]')!.focus());
      const matches = toggle.matches.bind(toggle);
      // A real pointer press supplies :active during blur, before its click closes the panel.
      using _pressed = vi
        .spyOn(toggle, "matches")
        .mockImplementation(
          (selector) => selector === "[data-right-panel-toggle]:active" || matches(selector),
        );
      await act(() => toggle.focus());
      expect(doc.activeElement).toBe(toggle);
      await screen.rerender(portal(false));
      expect(doc.activeElement).toBe(origin);
    } finally {
      frame.remove();
    }
  });

  it("restores the origin when a real toggle pointer click closes the panel", async () => {
    await using screen = await render(<Workspace open={false} />);
    await openPanelFromComposer(screen);
    await userEvent.click(screen.getByRole("button", { name: "Toggle right panel" }));
    await screen.rerender(<Workspace open={false} />);
    await expect.element(screen.getByRole("textbox", { name: "Message New thread" })).toHaveFocus();
  });

  it("never focuses a foreign document's proposed origin on unmount", async () => {
    const frame = document.createElement("iframe");
    document.body.append(frame);
    const doc = frame.contentDocument!;
    doc.body.innerHTML = '<div data-workspace-area="composer"><button>Foreign</button></div>';
    const foreign = doc.querySelector("button")!;
    const focus = vi.spyOn(foreign, "focus");
    const restore = () => foreign;
    try {
      await using screen = await render(<Workspace open restoreFocusOnUnmount={restore} />);
      await act(() => screen.getByRole("region", { name: "Open a surface" }).element().focus());
      await screen.rerender(
        <Workspace open={false} present={false} restoreFocusOnUnmount={restore} />,
      );
      await expect
        .element(screen.getByRole("button", { name: "Toggle right panel" }))
        .toHaveFocus();
      expect(focus).not.toHaveBeenCalled();
    } finally {
      focus.mockRestore();
      frame.remove();
    }
  });

  it.each(["hidden", "disconnected"])(
    "falls back to the local toggle for a %s origin",
    async (state) => {
      await using screen = await render(<Workspace open={false} />);
      await openPanelFromComposer(screen);
      const origin = screen.getByRole("textbox", { name: "Message New thread" }).element();
      await act(() => {
        if (state === "hidden") origin.setAttribute("hidden", "");
        else origin.remove();
      });
      try {
        await screen.rerender(<Workspace open={false} />);
        await expect
          .element(screen.getByRole("button", { name: "Toggle right panel" }))
          .toHaveFocus();
      } finally {
        // Restore the DOM React owns after exercising disconnection.
        if (state === "hidden") origin.removeAttribute("hidden");
        else document.querySelector('[data-workspace-area="composer"]')?.append(origin);
      }
    },
  );

  it("leaves focus where the user moved it when the panel closes", async () => {
    await using screen = await render(<Workspace open={false} />);
    await openPanelFromComposer(screen);
    const outside = document.createElement("button");
    document.body.append(outside);
    try {
      await act(() => outside.focus());
      await screen.rerender(<Workspace open={false} present={false} />);
      expect(document.activeElement).toBe(outside);
    } finally {
      outside.remove();
    }
  });

  it("returns focus to the composer when a panel opened from it unmounts", async () => {
    await using screen = await render(<Workspace open={false} />);
    await openPanelFromComposer(screen);

    await screen.rerender(<Workspace open={false} present={false} />);

    await expect.element(screen.getByRole("textbox", { name: "Message New thread" })).toHaveFocus();
  });
});

describe("PreviewPanelShell resize", () => {
  it("resizes the clipped content without changing the width property on its descendants", async () => {
    const storageKey = "test:preview-panel-live-width";
    const styles = document.createElement("style");
    styles.textContent = stylesheet;
    document.head.append(styles);
    const panel = (open: boolean) => (
      <div style={{ width: 1000 }}>
        <PreviewPanelShell
          mode="inline"
          defaultWidth={400}
          widthStorageKey={storageKey}
          open={open}
        >
          <div role="region" aria-label="Panel content" />
        </PreviewPanelShell>
      </div>
    );
    try {
      using _width = stubGlobal("innerWidth", 1000);
      await using screen = await render(panel(true));
      const handle = screen.getByRole("separator").element();
      const host = handle.parentElement!;
      const content = screen.getByRole("region", { name: "Panel content" }).element();
      const inheritedWidth = () => getComputedStyle(content).getPropertyValue("--resizable-width");
      const before = inheritedWidth();
      const pointer = { bubbles: true, pointerId: 1, button: 0 };
      // Synthetic events have no active browser pointer to capture.
      using _capture = vi.spyOn(handle, "setPointerCapture").mockImplementation(() => {});
      await act(() => {
        handle.dispatchEvent(new PointerEvent("pointerdown", { ...pointer, clientX: 500 }));
        handle.dispatchEvent(new PointerEvent("pointermove", { ...pointer, clientX: 460 }));
      });

      await vi.waitFor(() => {
        expect(host.getBoundingClientRect().width).toBe(440);
        expect(content.getBoundingClientRect().width).toBe(439);
      });
      expect(inheritedWidth()).toBe(before);

      await act(() => {
        handle.dispatchEvent(new PointerEvent("pointerup", { ...pointer, clientX: 460 }));
      });
      await screen.rerender(panel(false));
      expect(content.getBoundingClientRect().width).toBe(439);
    } finally {
      styles.remove();
      localStorage.removeItem(storageKey);
    }
  });

  it("clamps panel width to the row container without a synchronous clientWidth read on mount", async () => {
    const storageKey = "test:preview-panel-clamp-width";
    const styles = document.createElement("style");
    styles.textContent = stylesheet;
    document.head.append(styles);
    const clientWidthSpy = vi.spyOn(Element.prototype, "clientWidth", "get");
    const panel = (rowWidth: number) => (
      <div style={{ width: rowWidth }}>
        <PreviewPanelShell mode="inline" defaultWidth={600} widthStorageKey={storageKey} open>
          <div role="region" aria-label="Clamped panel" />
        </PreviewPanelShell>
      </div>
    );
    try {
      using _width = stubGlobal("innerWidth", 1280);
      await using screen = await render(panel(800));
      const host = screen.getByRole("separator").element().parentElement!;

      // 800 - 360 (sibling column min width) = 440px cap delivered by ResizeObserver.
      await vi.waitFor(() => {
        expect(host.getBoundingClientRect().width).toBe(440);
      });
      expect(clientWidthSpy).not.toHaveBeenCalled();

      await screen.rerender(panel(760));
      await vi.waitFor(() => {
        expect(host.getBoundingClientRect().width).toBe(400);
      });
    } finally {
      clientWidthSpy.mockRestore();
      styles.remove();
      localStorage.removeItem(storageKey);
    }
  });
});
