import type { ResolvedKeybindingsConfig } from "@t3tools/contracts/keybindings";
import {
  compileResolvedKeybindingsConfig,
  DEFAULT_RESOLVED_KEYBINDINGS,
} from "@t3tools/shared/keybindings";
import { useState } from "react";
import { createPortal } from "react-dom";
import { expect, it, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";
import { resolveShortcutCommand } from "../../keybindings";
import { isEditableFocused } from "../../lib/editableFocus";
import { OwnerWindowContext, useOwnerWindow } from "../../lib/ownerWindow";
import { isPreviewFocused } from "../../lib/previewFocus";
import { render } from "../../../test/render";
import { buildKeybindingRows, commandLabel } from "../settings/KeybindingsSettings.logic";
import type { ChatComposerHandle } from "./ChatComposer";
import { closeThreadFind, useThreadFindStore } from "./threadFindStore";
import { useChatShortcuts } from "./useChatShortcuts";

const defaults = DEFAULT_RESOLVED_KEYBINDINGS.filter((rule) => rule.command === "composer.focus");
const customFindChord = compileResolvedKeybindingsConfig([
  { key: "cmd+e", command: "composer.focus" },
]);
const custom = compileResolvedKeybindingsConfig([
  { key: "ctrl+alt+e", command: "composer.focus" },
  { key: "ctrl+alt+k", command: "composer.focus" },
]);

function Chat(props: {
  readonly label: string;
  readonly embedded?: boolean;
  readonly keybindings?: ResolvedKeybindingsConfig;
  readonly terminal?: boolean;
  readonly enabled?: boolean;
}) {
  const view = useOwnerWindow();
  const [composerElement, setComposerElement] = useState<HTMLDivElement | null>(null);
  const threadKey = `env-1:${props.label}`;
  useChatShortcuts({
    enabled: props.enabled ?? true,
    ...(props.embedded ? { embedded: true } : {}),
    composerElement,
    keybindings: props.keybindings ?? defaults,
    scriptKeybindings: [],
    getShortcutContext: (target) => ({
      terminalFocus: props.terminal ?? false,
      terminalOpen: props.terminal ?? false,
      previewFocus: isPreviewFocused(view.document),
      previewOpen: false,
      isDesktop: true,
      isWeb: false,
      modelPickerOpen: false,
      editableFocus: isEditableFocused(target),
      composerFocus: composerElement?.contains(view.document.activeElement) ?? false,
    }),
    threadFindActive: false,
    threadFindKey: threadKey,
    composerRef: {
      current: {
        focusWhereLeft: () =>
          composerElement?.querySelector<HTMLElement>('[data-testid="composer-editor"]')?.focus(),
        insertTextAtEnd: () => {
          throw new Error("Focus must not type into the draft");
        },
      } as Partial<ChatComposerHandle> as ChatComposerHandle,
    },
    branchToolbarRef: { current: null },
    closeThreadFind: () => {},
    commands: {},
    fallback: () => undefined,
  });
  return (
    <div {...(props.embedded ? { "data-side-chat-pane": "" } : {})}>
      <div tabIndex={0} data-thread-find-key={threadKey} aria-label={`${props.label} timeline`}>
        Selected words
      </div>
      <div ref={setComposerElement}>
        <div
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          data-testid="composer-editor"
          aria-label={`${props.label} composer`}
        >
          Untouched draft
        </div>
      </div>
    </div>
  );
}

it("declares the Mac desktop default only, with multiple configurable rows", () => {
  const event = {
    key: "d",
    code: "KeyD",
    metaKey: true,
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
  };
  expect(
    resolveShortcutCommand(event, defaults, {
      platform: "MacIntel",
      context: { isDesktop: true, isWeb: false },
    }),
  ).toBe("composer.focus");
  expect(
    resolveShortcutCommand(event, defaults, {
      platform: "MacIntel",
      context: { isDesktop: false, isWeb: true },
    }),
  ).toBeNull();
  expect(
    resolveShortcutCommand(event, defaults, {
      platform: "Linux",
      context: { isDesktop: true, isWeb: false },
    }),
  ).toBeNull();
  const commands = (
    keys: typeof event,
    platform: string,
    context: NonNullable<NonNullable<Parameters<typeof resolveShortcutCommand>[2]>["context"]>,
  ) => resolveShortcutCommand(keys, DEFAULT_RESOLVED_KEYBINDINGS, { platform, context });
  const macDesktop = { isDesktop: true, isWeb: false };
  expect(commands(event, "MacIntel", macDesktop)).toBe("composer.focus");
  expect(commands({ ...event, shiftKey: true }, "MacIntel", macDesktop)).toBe("diff.toggle");
  expect(commands(event, "MacIntel", { isDesktop: false, isWeb: true })).toBe("diff.toggle");
  expect(commands({ ...event, metaKey: false, ctrlKey: true }, "Linux", macDesktop)).toBe(
    "diff.toggle",
  );
  expect(commands(event, "MacIntel", { ...macDesktop, terminalFocus: true })).toBe(
    "terminal.split",
  );
  expect(
    commands({ ...event, shiftKey: true }, "MacIntel", { ...macDesktop, terminalFocus: true }),
  ).toBe("terminal.splitVertical");
  expect(
    commands({ ...event, shiftKey: true }, "MacIntel", { isDesktop: false, isWeb: true }),
  ).toBeNull();
  expect(
    commands({ ...event, metaKey: false, ctrlKey: true, shiftKey: true }, "Linux", macDesktop),
  ).toBeNull();
  expect(
    buildKeybindingRows(DEFAULT_RESOLVED_KEYBINDINGS, "MacIntel").find(
      (row) => row.command === "composer.dictation",
    ),
  ).toMatchObject({ isUnassigned: true, previewLabels: [] });
  expect(commandLabel("composer.focus")).toBe("Focus Composer");
  expect(
    buildKeybindingRows(custom)
      .filter((row) => row.command === "composer.focus")
      .map((row) => row.key)
      .sort(),
  ).toEqual(["ctrl+alt+e", "ctrl+alt+k"]);
});

it("focuses the main or side composer and keeps Cmd+E for the selected timeline's Find", async () => {
  using _platform = vi.spyOn(navigator, "platform", "get").mockReturnValue("MacIntel");
  closeThreadFind();
  await using screen = await render(
    <>
      <Chat label="main" />
      <Chat label="side" embedded />
    </>,
    { router: false },
  );
  for (const label of ["main", "side"]) {
    const timeline = screen.getByLabelText(`${label} timeline`).element() as HTMLElement;
    timeline.focus();
    timeline.ownerDocument.getSelection()?.removeAllRanges();
    await userEvent.keyboard("{Meta>}d{/Meta}");
    await expect.element(screen.getByLabelText(`${label} composer`)).toHaveFocus();
    expect(screen.getByLabelText(`${label} composer`).element().textContent).toBe(
      "Untouched draft",
    );
    timeline.focus();
    timeline.ownerDocument.getSelection()?.selectAllChildren(timeline);
    await userEvent.keyboard("{Meta>}e{/Meta}");
    expect(useThreadFindStore.getState().seed).toEqual({
      threadKey: `env-1:${label}`,
      query: "Selected words",
    });
    expect(document.activeElement).toBe(timeline);
    timeline.ownerDocument.getSelection()?.removeAllRanges();
  }
  closeThreadFind();
});

it("leaves preview, editable Find, selected text, and modal keys alone, and accepts a custom chord", async () => {
  using _platform = vi.spyOn(navigator, "platform", "get").mockReturnValue("MacIntel");
  await using screen = await render(
    <>
      <Chat label="main" keybindings={[...defaults, ...customFindChord, ...custom]} />
      <div data-preview-panel-mode="inline">
        <button>Preview</button>
      </div>
      <input aria-label="Find in thread" data-thread-find-bar defaultValue="search" />
      <div aria-label="Other text" tabIndex={0}>
        Native selection
      </div>
    </>,
    { router: false },
  );
  const composer = screen.getByLabelText("main composer").element();
  for (const target of [
    screen.getByRole("button", { name: "Preview" }),
    screen.getByLabelText("Find in thread"),
    screen.getByLabelText("Other text"),
  ]) {
    const element = target.element() as HTMLElement;
    element.focus();
    if (element.getAttribute("aria-label") === "Other text")
      document.getSelection()?.selectAllChildren(element);
    await userEvent.keyboard("{Meta>}e{/Meta}");
    expect(document.activeElement).toBe(element);
    if (element.getAttribute("aria-label") !== "Other text") {
      await userEvent.keyboard("{Meta>}d{/Meta}");
      expect(document.activeElement).toBe(element);
    }
    expect(document.activeElement).not.toBe(composer);
    document.getSelection()?.removeAllRanges();
  }
  const timeline = screen.getByLabelText("main timeline").element() as HTMLElement;
  const modal = document.createElement("div");
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  document.body.append(modal);
  try {
    timeline.focus();
    await userEvent.keyboard("{Meta>}d{/Meta}");
    expect(document.activeElement).toBe(timeline);
  } finally {
    modal.remove();
  }
  timeline.focus();
  document.getSelection()?.selectAllChildren(timeline);
  await userEvent.keyboard("{Meta>}e{/Meta}");
  expect(useThreadFindStore.getState().seed).toEqual({
    threadKey: "env-1:main",
    query: "Selected words",
  });
  expect(document.activeElement).toBe(timeline);
  document.getSelection()?.removeAllRanges();
  closeThreadFind();
  await userEvent.keyboard("{Control>}{Alt>}k{/Alt}{/Control}");
  expect(document.activeElement).toBe(composer);
  expect(composer.textContent).toBe("Untouched draft");
});

it("does not consume a custom shortcut while terminal input owns focus", async () => {
  await using screen = await render(<Chat label="main" keybindings={custom} terminal />, {
    router: false,
  });
  const timeline = screen.getByLabelText("main timeline").element() as HTMLElement;
  timeline.focus();
  await userEvent.keyboard("{Control>}{Alt>}k{/Alt}{/Control}");
  expect(document.activeElement).toBe(timeline);
});

it("focuses only the composer in the pop-out's owning document", async () => {
  using _platform = vi.spyOn(navigator, "platform", "get").mockReturnValue("MacIntel");
  function PopOut() {
    const [frame, setFrame] = useState<HTMLIFrameElement | null>(null);
    const view = frame?.contentWindow;
    return (
      <>
        <Chat label="main" />
        <iframe title="Pop-out" sandbox="allow-same-origin" ref={setFrame} />
        {view &&
          createPortal(
            <OwnerWindowContext value={view}>
              <Chat label="popout" />
            </OwnerWindowContext>,
            view.document.body,
          )}
      </>
    );
  }
  await using screen = await render(<PopOut />, { router: false });
  const frame = screen.getByTitle("Pop-out").element() as HTMLIFrameElement;
  const doc = frame.contentDocument!;
  const timeline = await vi.waitFor(() => {
    const target = doc.querySelector<HTMLElement>('[aria-label="popout timeline"]');
    expect(target).not.toBeNull();
    return target!;
  });
  timeline.focus();
  timeline.dispatchEvent(
    new KeyboardEvent("keydown", {
      key: "d",
      code: "KeyD",
      metaKey: true,
      bubbles: true,
      cancelable: true,
    }),
  );
  expect(doc.activeElement?.getAttribute("aria-label")).toBe("popout composer");
  expect(document.activeElement?.getAttribute("aria-label")).not.toBe("main composer");
});
