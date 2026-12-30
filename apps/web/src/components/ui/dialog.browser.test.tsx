import { describe, expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import "~/index.css";

import { requestConfirmDialog, resetConfirmDialogForTests } from "~/confirmDialog";
import { act, render } from "../../../test/render";
import { ConfirmDialogHost } from "../ConfirmDialogHost";
import { Dialog, DialogPopup, DialogTitle } from "./dialog";
import { Select, SelectItem, SelectPopup, SelectTrigger } from "./select";
import { Sheet, SheetPopup, SheetTitle } from "./sheet";

describe("dialog initial focus", () => {
  it.each([
    {
      label: "destructive opt-in",
      options: { variant: "destructive", initialFocus: "confirm" },
      focused: "Cancel",
      confirmed: false,
    },
    { label: "opt-in", options: { initialFocus: "confirm" }, focused: "Confirm", confirmed: true },
  ] as const)(
    "focuses $focused for a $label confirmation",
    async ({ options, focused, confirmed }) => {
      resetConfirmDialogForTests();
      await using _screen = await render(<ConfirmDialogHost />);
      let confirmation: Promise<boolean> | undefined;
      await act(() => {
        confirmation = requestConfirmDialog("Continue?", options);
      });

      await expect.element(page.getByRole("button", { name: focused, exact: true })).toHaveFocus();
      await userEvent.keyboard("{Enter}");
      await expect(confirmation).resolves.toBe(confirmed);
    },
  );
});

it.each(["dialog", "sheet"] as const)(
  "keeps the owning %s open after a held Escape closes its picker",
  async (kind) => {
    const onOpenChange = vi.fn();
    const onValueChange = vi.fn();
    const picker = (
      <Select defaultValue="one" onValueChange={onValueChange}>
        <SelectTrigger aria-label="Choose value">Choose value</SelectTrigger>
        <SelectPopup>
          <SelectItem value="one">One</SelectItem>
          <SelectItem value="two">Two</SelectItem>
        </SelectPopup>
      </Select>
    );
    await using _screen = await render(
      kind === "dialog" ? (
        <Dialog defaultOpen onOpenChange={onOpenChange}>
          <DialogPopup>
            <DialogTitle>Parent</DialogTitle>
            {picker}
          </DialogPopup>
        </Dialog>
      ) : (
        <Sheet defaultOpen onOpenChange={onOpenChange}>
          <SheetPopup transitionDurationMs={0}>
            <SheetTitle>Parent</SheetTitle>
            {picker}
          </SheetPopup>
        </Sheet>
      ),
    );
    const parent = page.getByRole("dialog", { name: "Parent" });
    const trigger = page.getByRole("combobox", { name: "Choose value" });
    await userEvent.click(trigger);
    await expect.element(page.getByRole("option", { name: "Two" })).toBeVisible();

    await userEvent.keyboard("{Escape>3/}");
    await expect.element(page.getByRole("option", { name: "Two" })).not.toBeInTheDocument();
    await expect.element(parent).toBeVisible();
    await expect.element(trigger).toHaveFocus();
    expect(onValueChange).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();

    // A later repeat of that press arrives after the nested picker has fully unmounted.
    for (const init of [{ repeat: true }, { isComposing: true }, { keyCode: 229 }]) {
      await act(() => {
        trigger.element().dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "Escape",
            bubbles: true,
            cancelable: true,
            ...init,
          }),
        );
      });
      await expect.element(parent).toBeVisible();
      expect(onOpenChange).not.toHaveBeenCalled();
    }

    // An event in a different document cannot dismiss this modal.
    const other = document.body.appendChild(document.createElement("iframe"));
    try {
      other.contentDocument!.body.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
      );
      await expect.element(parent).toBeVisible();
      expect(onOpenChange).not.toHaveBeenCalled();
    } finally {
      other.remove();
    }

    await userEvent.keyboard("{Escape}");
    await expect.element(parent).not.toBeInTheDocument();
    expect(onOpenChange).toHaveBeenCalledOnce();
    expect(onOpenChange.mock.calls[0]?.[0]).toBe(false);
  },
);
