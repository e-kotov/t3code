import { createCitationCommentInput } from "~/lib/forkCitationCommentInput";
import {
  prepareForkCitationAnchor,
  registerActiveCite,
  citeSelectionInput,
} from "./forkCitationInputRouting";
import { useState } from "react";
import {
  type AssistantCitationSourceAnchor,
  captureAssistantMessageOpening,
  resolveAssistantCitationRange,
} from "~/lib/assistantTextSelection";
import type { ChatComposerHandle } from "./ChatComposer";
import { useChatShortcuts } from "./useChatShortcuts";
import { usePasteToFocusComposer } from "./usePasteToFocusComposer";
import { AssistantCitationChip } from "./AssistantCitationChip";
import { threadChipCopyTarget } from "@t3tools/client-runtime/thread-reference";
import {
  COMPOSER_CONTEXT_CLIPBOARD_MIME,
  encodeComposerContextFragment,
} from "@t3tools/shared/composerContextClipboard";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import { page } from "vite-plus/test/browser";
import {
  ASSISTANT_CITATION_MAX_ID_LENGTH,
  ASSISTANT_CITATION_MAX_TEXT_LENGTH,
  type AssistantCitation,
} from "@t3tools/contracts/assistantCitations";
import { EnvironmentId, MessageId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { expect, it, vi } from "vite-plus/test";
import { act, render } from "../../../test/render";
import { AssistantSelectionToolbar } from "./AssistantSelectionToolbar";
import { pasteTextToFocusComposer, shouldTypeToFocusComposer } from "./composerFocusRedirect";
import { useTypeToFileComment } from "../files/forkFileCommentInput";

const settings = vi.hoisted(() => ({ typingWithSelection: "composer" }));
vi.mock(import("~/hooks/useSettings"), async (importOriginal) => ({
  ...(await importOriginal()),
  getClientSettings: () => ({
    ...DEFAULT_CLIENT_SETTINGS,
    typingWithSelection: settings.typingWithSelection as "composer" | "cite",
  }),
}));

it("does not route fullscreen video keys or paste into file comments", async () => {
  const previous = settings.typingWithSelection;
  settings.typingWithSelection = "cite";
  const source = document.createElement("p");
  source.textContent = "Selected file text";
  document.body.append(source);
  using _cleanup = {
    [Symbol.dispose]: () => {
      settings.typingWithSelection = previous;
      window.getSelection()?.removeAllRanges();
      source.remove();
    },
  };
  const range = document.createRange();
  range.selectNodeContents(source);
  window.getSelection()?.removeAllRanges();
  window.getSelection()?.addRange(range);
  const begin = vi.fn();
  function FileCommentSurface() {
    useTypeToFileComment(source, () => ({ range, begin }));
    return null;
  }
  await using _screen = await render(<FileCommentSurface />, { router: false });
  const video = document.createElement("video");
  using fullscreen = vi.spyOn(document, "fullscreenElement", "get").mockReturnValue(video);
  const space = new KeyboardEvent("keydown", { key: " ", cancelable: true });
  expect(shouldTypeToFocusComposer(space)).toBe(false);
  expect(space.defaultPrevented).toBe(false);
  const clipboardData = new DataTransfer();
  clipboardData.setData("text/plain", "file comment");
  const paste = new ClipboardEvent("paste", { clipboardData, cancelable: true });
  expect(pasteTextToFocusComposer(paste)).toBeNull();
  expect(paste.defaultPrevented).toBe(false);
  expect(begin).not.toHaveBeenCalled();
  fullscreen.mockReturnValue(null);
  const ordinary = new KeyboardEvent("keydown", { key: "x", cancelable: true });
  expect(shouldTypeToFocusComposer(ordinary)).toBe(false);
  expect(ordinary.defaultPrevented).toBe(true);
  expect(begin).toHaveBeenCalledTimes(1);
});

it("jumps to a saved quote that included an old code-block label", () => {
  const source = document.createElement("section");
  source.innerHTML =
    '<p>Before</p><div class="select-none">typescript</div><pre>console.log(1)</pre>';
  const oldText = "Before\ntypescript\nconsole.log(1)";
  const range = resolveAssistantCitationRange(source, {
    text: oldText,
    start: 0,
    end: oldText.length,
    prefix: "",
    suffix: "",
  });
  expect(range?.startContainer).toBe(source.querySelector("p")?.firstChild);
  expect(range?.endContainer).toBe(source.querySelector("pre")?.firstChild);
  expect(range?.endOffset).toBe("console.log(1)".length);
  expect(captureAssistantMessageOpening(source, "")?.text).toBe("Before\nconsole.log(1)");
});

it("prefers the saved context over an unrelated exact quote in ordinary text", () => {
  const source = document.createElement("section");
  source.innerHTML =
    "<p>Other Before typescript console.log(1) Elsewhere</p>" +
    '<p>Context</p><p>Before</p><div class="select-none">typescript</div>' +
    "<pre>console.log(1)</pre><p>After</p>";
  const quoted = "Before\ntypescript\nconsole.log(1)";
  const range = resolveAssistantCitationRange(source, {
    text: quoted,
    start: 0,
    end: quoted.length,
    prefix: "Context ",
    suffix: " After",
  });
  expect(range?.startContainer).toBe(source.querySelector("p:nth-of-type(3)")?.firstChild);
  expect(range?.endContainer).toBe(source.querySelector("pre")?.firstChild);
});

it("routes selected assistant text through Cite only when enabled", async () => {
  settings.typingWithSelection = "composer";
  const viewport = document.createElement("div");
  const source = document.createElement("p");
  source.dataset.assistantCitationSource = "message";
  source.textContent = "Selected assistant text";
  viewport.append(source);
  document.body.append(viewport);
  using _viewport = {
    [Symbol.dispose]: () => {
      window.getSelection()?.removeAllRanges();
      viewport.remove();
    },
  };
  const onCite = vi.fn(
    (
      _citation: AssistantCitation,
      _anchor: import("~/lib/assistantTextSelection").AssistantCitationSourceAnchor,
    ) => true,
  );
  await using _screen = await render(
    <AssistantSelectionToolbar
      isWorking={false}
      viewport={viewport}
      threadRef={{
        environmentId: EnvironmentId.make("environment"),
        threadId: ThreadId.make("thread"),
      }}
      onCite={onCite}
    />,
    { router: false },
  ); // Selection handling does not use navigation.
  const select = async (name = "Cite selection in composer") => {
    const range = document.createRange();
    range.selectNodeContents(source);
    await act(async () => {
      source.dispatchEvent(
        new PointerEvent("pointerdown", { bubbles: true, isPrimary: true, button: 0 }),
      );
      window.getSelection()?.removeAllRanges();
      window.getSelection()?.addRange(range);
      source.dispatchEvent(
        new PointerEvent("pointerup", { bubbles: true, isPrimary: true, button: 0 }),
      );
      source.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, button: 0 }));
    });
    await expect.element(page.getByRole("button", { name })).toBeVisible();
  };
  await select();
  expect(
    shouldTypeToFocusComposer(new KeyboardEvent("keydown", { key: "a", cancelable: true })),
  ).toBe(true);
  expect(onCite).not.toHaveBeenCalled();
  const plainText = new DataTransfer();
  plainText.setData("text/plain", "composer paste");
  expect(pasteTextToFocusComposer(new ClipboardEvent("paste", { clipboardData: plainText }))).toBe(
    "composer paste",
  );
  settings.typingWithSelection = "cite";
  const copied = threadChipCopyTarget(
    { environmentId: EnvironmentId.make("environment"), threadId: ThreadId.make("thread") },
    "Copied thread",
  );
  const context = new DataTransfer();
  context.setData("text/plain", copied.value);
  context.setData(
    COMPOSER_CONTEXT_CLIPBOARD_MIME,
    encodeComposerContextFragment(copied.fragment!)!,
  );
  const pasteContext = new ClipboardEvent("paste", { clipboardData: context, cancelable: true });
  expect(pasteTextToFocusComposer(pasteContext)).toBe(copied.value);
  expect(pasteContext.defaultPrevented).toBe(false);
  const files = new DataTransfer();
  files.items.add(new File(["file"], "test.txt", { type: "text/plain" }));
  files.setData("text/plain", "file text");
  expect(
    pasteTextToFocusComposer(new ClipboardEvent("paste", { clipboardData: files })),
  ).toBeNull();
  for (const modifiers of [
    { ctrlKey: true },
    { metaKey: true },
    { altKey: true },
    { isComposing: true },
    { keyCode: 229 },
  ]) {
    expect(
      shouldTypeToFocusComposer(new KeyboardEvent("keydown", { key: "a", ...modifiers })),
    ).toBe(false);
  }
  expect(onCite).not.toHaveBeenCalled();
  viewport.dataset.surfaceLauncherKeys = "a";
  const launcherKey = new KeyboardEvent("keydown", { key: "a", cancelable: true });
  expect(shouldTypeToFocusComposer(launcherKey)).toBe(false);
  expect(launcherKey.defaultPrevented).toBe(false);
  expect(onCite).not.toHaveBeenCalled();
  delete viewport.dataset.surfaceLauncherKeys;
  await act(async () => {
    expect(
      shouldTypeToFocusComposer(new KeyboardEvent("keydown", { key: "a", cancelable: true })),
    ).toBe(false);
    expect(
      shouldTypeToFocusComposer(
        new KeyboardEvent("keydown", { key: "b", repeat: true, cancelable: true }),
      ),
    ).toBe(false);
    const chunk = new DataTransfer();
    chunk.setData("text/plain", "cd");
    expect(
      pasteTextToFocusComposer(
        new ClipboardEvent("paste", { clipboardData: chunk, cancelable: true }),
      ),
    ).toBeNull();
  });
  expect(onCite).toHaveBeenCalledTimes(1);
  expect(onCite.mock.lastCall?.[1]).toMatchObject({ initialComment: "abcd" });
  await select();
  const data = new DataTransfer();
  data.setData("text/plain", "dictated comment");
  await act(async () => {
    expect(
      pasteTextToFocusComposer(
        new ClipboardEvent("paste", { clipboardData: data, cancelable: true }),
      ),
    ).toBeNull();
    data.setData("text/plain", " continued");
    expect(
      pasteTextToFocusComposer(
        new ClipboardEvent("paste", { clipboardData: data, cancelable: true }),
      ),
    ).toBeNull();
  });
  expect(onCite.mock.lastCall?.[1]).toMatchObject({ initialComment: "dictated comment continued" });
  await select();
  await act(async () => {
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
  expect(onCite).toHaveBeenCalledTimes(2);
  expect(shouldTypeToFocusComposer(new KeyboardEvent("keydown", { key: "z" }))).toBe(true);
  expect(onCite).toHaveBeenCalledTimes(2);
  source.dataset.assistantCitationSource = "m".repeat(ASSISTANT_CITATION_MAX_ID_LENGTH + 1);
  await select();
  for (const key of ["a", "b"]) {
    const event = new KeyboardEvent("keydown", { key, cancelable: true });
    expect(shouldTypeToFocusComposer(event)).toBe(true);
    expect(event.defaultPrevented).toBe(false);
  }
  const fallbackPaste = new ClipboardEvent("paste", { clipboardData: plainText, cancelable: true });
  expect(pasteTextToFocusComposer(fallbackPaste)).toBe("composer paste");
  expect(fallbackPaste.defaultPrevented).toBe(false);
  expect(onCite).toHaveBeenCalledTimes(2);
  source.textContent = "x".repeat(ASSISTANT_CITATION_MAX_TEXT_LENGTH + 1);
  await select("Selection is too long to cite");
  expect(shouldTypeToFocusComposer(new KeyboardEvent("keydown", { key: "a" }))).toBe(true);
  expect(onCite).toHaveBeenCalledTimes(2);
});

function InputHarness({ viewport, onCancel }: { viewport: HTMLElement; onCancel: () => void }) {
  const [editor, setEditor] = useState<{
    citation: AssistantCitation;
    anchor: AssistantCitationSourceAnchor;
  } | null>(null);
  const composerRef = {
    current: {
      insertTextAtEnd: () => {
        throw new Error("Main composer must not receive citation input");
      },
      isModelPickerOpen: () => false,
    } as Partial<ChatComposerHandle> as ChatComposerHandle,
  };
  useChatShortcuts({
    enabled: true,
    keybindings: [],
    scriptKeybindings: [],
    getShortcutContext: () => ({
      terminalFocus: false,
      terminalOpen: false,
      previewFocus: false,
      previewOpen: false,
      isWeb: true,
      isDesktop: false,
      modelPickerOpen: false,
    }),
    threadFindActive: false,
    composerRef,
    branchToolbarRef: { current: null },
    closeThreadFind: () => {},
    commands: {},
    fallback: () => undefined,
  });
  usePasteToFocusComposer(ThreadId.make("thread"), composerRef);
  return (
    <>
      <AssistantSelectionToolbar
        isWorking={false}
        viewport={viewport}
        threadRef={{
          environmentId: EnvironmentId.make("environment"),
          threadId: ThreadId.make("thread"),
        }}
        onCite={(citation, anchor) => {
          setEditor({ citation, anchor });
          return true;
        }}
      />
      {editor ? (
        <AssistantCitationChip
          citation={editor.citation}
          commentEditor={{
            open: true,
            sourceAnchor: editor.anchor,
            onSave: () => true,
            onOpenChange: (open) => {
              if (!open) {
                onCancel();
                setEditor(null);
              }
            },
          }}
        />
      ) : null}
    </>
  );
}

it.each(["Backspace", "Escape", "Enter", "side chat"])(
  "routes keyboard and paste into a mounting editor; %s edits, cancels, or consumes Enter without saving",
  async (editingKey) => {
    settings.typingWithSelection = "cite";
    const viewport = document.createElement("div");
    const source = document.createElement("p");
    source.dataset.assistantCitationSource = "message";
    source.textContent = "Selected assistant text";
    viewport.append(source);
    document.body.append(viewport);
    using _viewport = {
      [Symbol.dispose]: () => {
        window.getSelection()?.removeAllRanges();
        viewport.remove();
      },
    };
    const onCancel = vi.fn();
    await using _screen = await render(<InputHarness viewport={viewport} onCancel={onCancel} />);
    const range = document.createRange();
    range.selectNodeContents(source);
    await act(async () => {
      source.dispatchEvent(
        new PointerEvent("pointerdown", { bubbles: true, isPrimary: true, button: 0 }),
      );
      window.getSelection()?.removeAllRanges();
      window.getSelection()?.addRange(range);
      source.dispatchEvent(
        new PointerEvent("pointerup", { bubbles: true, isPrimary: true, button: 0 }),
      );
      source.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, button: 0 }));
    });
    await expect
      .element(page.getByRole("button", { name: "Cite selection in composer" }))
      .toBeVisible();
    const key = (key: string) =>
      document.body.dispatchEvent(
        new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
      );
    await act(async () => {
      if (editingKey === "side chat") viewport.dataset.sideChatPane = "true";
      key("a");
      const clipboardData = new DataTransfer();
      clipboardData.setData("text/plain", "bx");
      document.body.dispatchEvent(
        new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }),
      );
      if (editingKey === "side chat") return;
      key(editingKey);
      if (editingKey !== "Escape") {
        key("Delete");
        key("c");
      }
    });
    if (editingKey === "side chat") {
      expect(onCancel).not.toHaveBeenCalled();
      await expect.element(page.getByRole("textbox")).not.toBeInTheDocument();
    } else if (editingKey === "Escape") {
      expect(onCancel).toHaveBeenCalledOnce();
      await expect.element(page.getByRole("textbox")).not.toBeInTheDocument();
    } else {
      await expect
        .element(page.getByRole("textbox"))
        .toHaveValue(editingKey === "Backspace" ? "abc" : "abxc");
      const input = document.querySelector<HTMLTextAreaElement>("textarea")!;
      await vi.waitFor(() => expect(document.activeElement).toBe(input));
      expect(input.selectionStart).toBe(input.value.length);
      expect(input.selectionEnd).toBe(input.value.length);
    }
  },
);

it("prepares the same citation anchor for mouse, touch and keyboard comments", () => {
  const source = document.createElement("p");
  using _bounds = vi
    .spyOn(source, "getBoundingClientRect")
    .mockReturnValue(new DOMRect(10, 20, 100, 40));
  const sourceAnchor = { source, viewport: source, range: document.createRange() };
  const citation: AssistantCitation = {
    version: 1,
    environmentId: EnvironmentId.make("env"),
    threadId: ThreadId.make("thread"),
    messageId: MessageId.make("message"),
    text: "quote",
    start: 0,
    end: 5,
    prefix: "",
    suffix: "",
  };
  const selection = { citation, sourceAnchor };
  const event = (detail: number, pointerType: string) =>
    ({
      detail,
      clientX: 35,
      clientY: 45,
      nativeEvent: new PointerEvent("click", { pointerType }),
    }) as unknown as NonNullable<Parameters<typeof prepareForkCitationAnchor>[2]>;
  expect(prepareForkCitationAnchor(null)).toBeNull();
  expect(
    prepareForkCitationAnchor({ ...selection, citation: { ...citation, text: "" } }),
  ).toBeNull();
  expect(prepareForkCitationAnchor(selection)).toEqual(sourceAnchor);
  expect(prepareForkCitationAnchor(selection, undefined, event(1, "mouse"))).toEqual({
    ...sourceAnchor,
    clickedAt: { x: 25, y: 25 },
  });
  for (const activation of [event(1, "touch"), event(0, "mouse")]) {
    const anchor = prepareForkCitationAnchor(selection, "", activation);
    expect(anchor?.clickedAt).toBeUndefined();
    expect(anchor?.initialComment).toBe("");
    expect(anchor?.commentInput?.text).toBe("");
    expect(anchor?.commentInput?.pending).toBe(true);
  }
  expect(sourceAnchor).not.toHaveProperty("clickedAt");
});

it("releases pending input when its toolbar leaves the foreground", () => {
  settings.typingWithSelection = "cite";
  window.getSelection()?.removeAllRanges();
  const input = createCitationCommentInput("a");
  const anchor = {
    source: document.body,
    viewport: document.body,
    range: document.createRange(),
    commentInput: input,
  };
  const unregister = registerActiveCite(() => anchor);
  using _registration = { [Symbol.dispose]: unregister };
  expect(citeSelectionInput(new Event("input", { cancelable: true }), "a")).toBe(true);
  unregister();
  const later = new Event("input", { cancelable: true });
  expect(citeSelectionInput(later, "b")).toBe(false);
  expect(later.defaultPrevented).toBe(false);
  expect(input.pending).toBe(false);
  expect(input.text).toBe("a");
});

it("does not let an old toolbar release a newer toolbar's pending input", () => {
  settings.typingWithSelection = "cite";
  window.getSelection()?.removeAllRanges();
  const oldInput = createCitationCommentInput("old");
  const input = createCitationCommentInput("new");
  const source = { source: document.body, viewport: document.body, range: document.createRange() };
  const oldUnregister = registerActiveCite(() => ({ ...source, commentInput: oldInput }));
  using _old = { [Symbol.dispose]: oldUnregister };
  citeSelectionInput(new Event("input", { cancelable: true }), "old");
  using _new = { [Symbol.dispose]: registerActiveCite(() => ({ ...source, commentInput: input })) };
  citeSelectionInput(new Event("input", { cancelable: true }), "new");
  oldUnregister();
  expect(oldInput.pending).toBe(false);
  expect(citeSelectionInput(new Event("input", { cancelable: true }), "er")).toBe(true);
  expect(input.text).toBe("newer");
});
