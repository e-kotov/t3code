import { DEFAULT_THEMES, preloadHighlighter } from "@pierre/diffs";
import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ProjectReadFileResult } from "@t3tools/contracts/project";
import { createAssistantTextSelector } from "@t3tools/shared/assistantCitations";
import { fileContentRevision } from "@t3tools/shared/fileContentRevision";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import type { ReactNode } from "react";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { useComposerDraftStore } from "~/composerDraftStore";
import { reviewCommentContextRecord, reviewCommentFromRecord } from "~/lib/composerContextRecords";
import { __setClientSettingsForTests, getClientSettings } from "~/hooks/useSettings";
import { pasteTextToFocusComposer, shouldTypeToFocusComposer } from "../chat/composerFocusRedirect";
import type { ChatComposerHandle } from "../chat/ChatComposer";
import { useChatShortcuts } from "../chat/useChatShortcuts";
import { usePasteToFocusComposer } from "../chat/usePasteToFocusComposer";
import "../../index.css";
import { act, render, type Screen } from "../../../test/render";
import { observeFileSelectionActions } from "./forkFileSelectionActions";

const state = vi.hoisted(() => ({
  file: null as ProjectReadFileResult | null,
  optimistic: null as ProjectReadFileResult | null,
  replaces: null as string[] | null,
  // The file query re-renders the panel with the optimistic contents, as the app's atom does.
  listeners: new Set<() => void>(),
  writeFile: vi.fn(),
}));

vi.mock(import("@t3tools/client-runtime/state/runtime"), async (original) => ({
  ...(await original()),
  runAtomCommand: ((_registry: unknown, _command: unknown, request: unknown) =>
    state.writeFile(request)) as never,
}));
vi.mock(import("~/state/session"), async (original) => ({
  ...(await original()),
  readEnvironmentScope: () => true,
  useEnvironmentScope: () => true,
}));
vi.mock(import("~/state/filesystem"), async (original) => ({
  ...(await original()),
  useFilesystemReadAccess: () => ({ canReadFiles: true, isPending: false, error: null }),
}));
vi.mock(import("~/state/use-atom-command"), async (original) => ({
  ...(await original()),
  useAtomCommand: (() => state.writeFile) as never,
}));
vi.mock(import("~/state/server"), async (original) => {
  const actual = await original();
  const { Atom } = await import("effect/reactivity");
  const noConfig = Atom.make(null);
  return {
    ...actual,
    serverEnvironment: { ...actual.serverEnvironment, configValueAtom: (() => noConfig) as never },
  };
});
vi.mock(import("~/remoteOpen"), async (original) => ({
  ...(await original()),
  useRemoteOpenState: () => ({ mode: "local-exec" }) as never,
  useRemoteOpenResolution: () => ({ state: { mode: "local-exec" }, isResolved: true }) as never,
}));
vi.mock(import("~/hooks/useTheme"), async (original) => ({
  ...(await original()),
  useTheme: () => ({ resolvedTheme: "dark" }) as never,
  useRenderedAppearance: () => "dark" as const,
}));
vi.mock(import("~/hooks/useWorkspaceMutationRefresh"), () => ({
  useWorkspaceMutationRefresh: vi.fn(),
}));
vi.mock(import("../DiffWorkerPoolProvider"), () => ({
  DiffWorkerPoolProvider: ({ children }: { children?: ReactNode }) => <>{children}</>,
}));
vi.mock(import("./FileBreadcrumbs"), () => ({ FileBreadcrumbs: () => <></> }));
vi.mock(import("./projectFilesQueryState"), async (original) => {
  const { useSyncExternalStore } = await import("react");
  const subscribe = (listener: () => void) => {
    state.listeners.add(listener);
    return () => state.listeners.delete(listener);
  };
  const current = () => state.optimistic ?? state.file;
  return {
    ...(await original()),
    useProjectFileQuery: () => ({
      data: useSyncExternalStore(subscribe, current),
      error: null,
      isPending: false,
      readError: null,
      isNotFile: false,
      isFile: true,
      changedOnDisk: false,
      isOverwriting: false,
      refresh: vi.fn(),
    }),
    getProjectFileContents: () => current()?.contents,
    getOptimisticProjectFileQueryData: () => state.optimistic,
    getUnsavedProjectFile: () =>
      state.replaces && state.optimistic
        ? {
            data: state.optimistic,
            saved: false as const,
            replaces: state.replaces,
            changedOnDisk: false,
          }
        : null,
    setProjectFileQueryData: (
      _environmentId: EnvironmentId,
      _cwd: string,
      relativePath: string,
      contents: string,
      shown: string,
    ) => {
      state.replaces ??= [fileContentRevision(shown)];
      state.optimistic = { relativePath, contents, truncated: false, byteLength: contents.length };
      for (const listener of state.listeners) listener();
    },
    confirmProjectFileQueryData: (
      _environmentId: EnvironmentId,
      _cwd: string,
      _relativePath: string,
      contents: string,
    ) => {
      if (state.optimistic?.contents !== contents) {
        if (state.replaces !== null) state.replaces = [fileContentRevision(contents)];
        return false;
      }
      state.replaces = null;
      return true;
    },
  };
});

import FilePreviewPanel from "./FilePreviewPanel";
import { buildSublineFileReviewComment } from "./forkFileSublineComments";

const environmentId = EnvironmentId.make("subline-comments-test");
const threadRef = { environmentId, threadId: ThreadId.make("thread") };

function setup(renderMarkdown: boolean) {
  const keys = ["t3code.fileExplorerOpen", "t3code.renderMarkdown"];
  const previous = keys.map((key) => localStorage.getItem(key));
  localStorage.setItem(keys[0]!, "false");
  localStorage.setItem(keys[1]!, String(renderMarkdown));
  state.optimistic = null;
  state.replaces = null;
  state.listeners.clear();
  useComposerDraftStore.getState().clearComposerContent(threadRef);
  state.writeFile.mockReset().mockResolvedValue(AsyncResult.success(undefined));
  return {
    [Symbol.dispose]() {
      window.getSelection()?.removeAllRanges();
      useComposerDraftStore.getState().clearComposerContent(threadRef);
      for (const [index, key] of keys.entries()) {
        const value = previous[index];
        if (value == null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
      }
    },
  };
}

function preview(relativePath: string, contents: string) {
  state.file = { relativePath, contents, byteLength: contents.length, truncated: false };
  return (
    <div style={{ display: "flex", width: 900, height: 650 }}>
      <FilePreviewPanel
        environmentId={environmentId}
        cwd="/workspace/project"
        projectName="Project"
        relativePath={relativePath}
        threadRef={threadRef}
        composerDraftTarget={threadRef}
        keybindings={[]}
        availableEditors={[]}
        openInShortcutEnabled={false}
        revealLine={null}
        revealRequestId={0}
        onOpenFile={vi.fn()}
        onNavigateFolder={vi.fn()}
        folderTrail={undefined}
        onPendingChange={vi.fn()}
        selectedFilePending={false}
        workspaceMutationId={null}
      />
    </div>
  );
}

async function selectDomRange(
  target: HTMLElement,
  startNode: Node,
  startOffset: number,
  endNode: Node,
  endOffset: number,
) {
  await act(async () => {
    target.dispatchEvent(
      new PointerEvent("pointerdown", {
        bubbles: true,
        composed: true,
        isPrimary: true,
        pointerType: "mouse",
        button: 0,
      }),
    );
    window.getSelection()?.setBaseAndExtent(startNode, startOffset, endNode, endOffset);
    target.dispatchEvent(
      new PointerEvent("pointerup", {
        bubbles: true,
        composed: true,
        isPrimary: true,
        pointerType: "mouse",
        button: 0,
      }),
    );
    target.dispatchEvent(
      new MouseEvent("mouseup", {
        bubbles: true,
        composed: true,
        button: 0,
      }),
    );
  });
}

function findTextNode(root: Node, needle: string): { node: Text; index: number } {
  const walker = root.ownerDocument!.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let current = walker.nextNode(); current; current = walker.nextNode()) {
    const text = current as Text;
    const index = text.data.indexOf(needle);
    if (index >= 0) return { node: text, index };
  }
  throw new Error(`Could not find text node containing "${needle}"`);
}

function highlightedText(name: string): string[] {
  return [...(CSS.highlights.get(name) ?? [])].map((range) => range.toString());
}

function shadow(screen: Screen) {
  return screen.container.querySelector("diffs-container")?.shadowRoot;
}

it("uses the large Markdown preview and retains full-document task offsets", async () => {
  using _settings = setup(true);
  await page.viewport(1200, 900);
  const intro = "# Guide\n\n~~~text\n" + "x".repeat(4_500) + "\n~~~\n";
  const task = "# Review\n\n- [ ] Verify the chunk offset\n";
  const tail = "# Appendix\n\n~~~text\n" + "y".repeat(34_000) + "\n~~~\n";
  const text = intro + "\n" + task + "\n" + tail;
  await using screen = await render(preview("docs/large-guide.md", text));
  await expect.element(screen.getByRole("heading", { name: "Guide" })).toBeVisible();
  expect(screen.container.querySelector("[data-markdown-comment-surface]")).toBeNull();
  await userEvent.click(screen.getByRole("checkbox"));
  await vi.waitFor(() => expect(state.optimistic?.contents).toBe(text.replace("- [ ]", "- [x]")));
});

function selectionTyping({ withProductionHooks = false } = {}) {
  const previous = getClientSettings();
  const keydown = (event: KeyboardEvent) => shouldTypeToFocusComposer(event);
  const paste = (event: ClipboardEvent) => pasteTextToFocusComposer(event);
  if (!withProductionHooks) {
    window.addEventListener("keydown", keydown, true);
    window.addEventListener("paste", paste, true);
  }
  return {
    set(value: "cite" | "composer") {
      __setClientSettingsForTests({ ...previous, typingWithSelection: value });
    },
    [Symbol.dispose]() {
      window.removeEventListener("keydown", keydown, true);
      window.removeEventListener("paste", paste, true);
      __setClientSettingsForTests(previous);
    },
  };
}

const testComposerHandle: Partial<ChatComposerHandle> = {
  insertTextAtEnd: () => false,
  pasteTextAtEnd: () => false,
  isModelPickerOpen: () => false,
};

function SidebarKeyboardHarness() {
  const composerRef = { current: testComposerHandle as ChatComposerHandle };
  useChatShortcuts({
    enabled: true,
    keybindings: [],
    scriptKeybindings: [],
    getShortcutContext: () => ({
      terminalFocus: false,
      terminalOpen: false,
      previewFocus: true,
      previewOpen: true,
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
  usePasteToFocusComposer(threadRef.threadId, composerRef);
  return null;
}

it("starts a rendered Markdown comment only for a live selection with typing enabled", async () => {
  using _settings = setup(true);
  using typing = selectionTyping();
  typing.set("composer");
  await page.viewport(1200, 900);
  await using screen = await render(preview("docs/guide.md", "# Guide\n\nPlease **read this**.\n"));

  const phrase = screen.getByText("read this", { exact: true });
  await expect.element(phrase).toBeVisible();
  const surface = screen.container.querySelector<HTMLElement>("[data-markdown-comment-surface]")!;
  const found = findTextNode(phrase.element(), "read this");
  const select = () =>
    selectDomRange(surface, found.node, found.index, found.node, found.index + "read this".length);
  const button = page.getByRole("button", { name: "Add a comment" });
  const input = page.getByRole("textbox", { name: 'Comment on lines L3 · "read this"' });
  await select();
  await expect.element(button).toBeVisible();
  expect(
    shouldTypeToFocusComposer(new KeyboardEvent("keydown", { key: "x", cancelable: true })),
  ).toBe(true);
  await expect.element(input).not.toBeInTheDocument();

  typing.set("cite");
  await select();
  await expect.element(button).toBeVisible();
  await act(async () => {
    window.getSelection()?.removeAllRanges();
    const stale = new KeyboardEvent("keydown", { key: "x", cancelable: true, bubbles: true });
    surface.dispatchEvent(stale);
    expect(stale.defaultPrevented).toBe(false);
  });
  await expect.element(input).not.toBeInTheDocument();

  await select();
  await expect.element(button).toBeVisible();
  const unrelated = document.createElement("input");
  screen.container.append(unrelated);
  try {
    const key = new KeyboardEvent("keydown", { key: "u", cancelable: true, bubbles: true });
    unrelated.dispatchEvent(key);
    expect(key.defaultPrevented).toBe(false);
  } finally {
    unrelated.remove();
  }
  await expect.element(input).not.toBeInTheDocument();

  await act(async () => {
    for (const init of [{ isComposing: true }, { keyCode: 229 }, { ctrlKey: true }]) {
      const shortcut = new KeyboardEvent("keydown", {
        key: "x",
        cancelable: true,
        bubbles: true,
        ...init,
      });
      surface.dispatchEvent(shortcut);
      expect(shortcut.defaultPrevented).toBe(false);
    }
    const key = new KeyboardEvent("keydown", { key: "A", cancelable: true, bubbles: true });
    surface.dispatchEvent(key);
    expect(key.defaultPrevented).toBe(true);
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", "sk why");
    const chunk = new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData });
    surface.dispatchEvent(chunk);
    expect(chunk.defaultPrevented).toBe(true);
  });
  await expect.element(input).toHaveFocus();
  await userEvent.keyboard("?");
  await expect.element(input).toHaveValue("Ask why?");
  await userEvent.keyboard("{Escape}");
  await expect.element(input).not.toBeInTheDocument();
  expect(
    useComposerDraftStore.getState().getComposerDraft(threadRef)?.reviewComments ?? [],
  ).toHaveLength(0);
});

it("creates, highlights, views, and deletes a subline comment in rendered Markdown", async () => {
  using _settings = setup(true);
  await page.viewport(1200, 900);
  const markdown = "# Guide\n\nPlease **clarify the retry limit** before shipping.\n";
  await using screen = await render(preview("docs/guide.md", markdown));

  const phraseLocator = screen.getByText("clarify the retry limit", { exact: true });
  await expect.element(phraseLocator).toBeVisible();
  const phraseElement = phraseLocator.element() as HTMLElement;
  const surface = screen.container.querySelector<HTMLElement>("[data-markdown-comment-surface]")!;
  const found = findTextNode(phraseElement, "clarify the retry limit");
  await selectDomRange(
    surface,
    found.node,
    found.index,
    found.node,
    found.index + "clarify the retry limit".length,
  );

  const commentButton = page.getByRole("button", { name: "Add a comment" });
  await expect.element(commentButton).toBeVisible();
  await userEvent.click(commentButton);

  await vi.waitFor(() =>
    expect(CSS.highlights.get("t3-file-markdown-comment-draft")?.size).toBe(1),
  );
  const input = page.getByRole("textbox", {
    name: 'Comment on lines L3 · "clarify the retry limit"',
  });
  await expect.element(input).toBeVisible();
  await input.fill("Explain exponential backoff.");
  await userEvent.click(page.getByRole("button", { name: "Comment", exact: true }));

  const comments =
    useComposerDraftStore.getState().getComposerDraft(threadRef)?.reviewComments ?? [];
  expect(comments).toHaveLength(1);
  expect(comments[0]).toMatchObject({
    filePath: "docs/guide.md",
    sectionId: "file-rendered:docs/guide.md",
    startIndex: 2,
    endIndex: 2,
    rangeLabel: 'L3 · "clarify the retry limit"',
    diff: "clarify the retry limit",
    text: "Explain exponential backoff.",
    quote: {
      text: "clarify the retry limit",
    },
  });

  await vi.waitFor(() => expect(CSS.highlights.get("t3-file-markdown-comment")?.size).toBe(1));
  const pill = screen.getByRole("button", { name: 'L3 · "clarify the retry limit"' });
  await expect.element(pill).toBeVisible();
  await userEvent.click(pill);
  await expect
    .element(page.getByText("Explain exponential backoff.", { exact: true }))
    .toBeVisible();

  await userEvent.click(page.getByRole("button", { name: "Delete comment" }));
  expect(
    useComposerDraftStore.getState().getComposerDraft(threadRef)?.reviewComments ?? [],
  ).toHaveLength(0);
  expect(state.writeFile).not.toHaveBeenCalled();
});

it("creates and restores subline comments from text selections in read-only external source files", async () => {
  using _settings = setup(false);
  using typing = selectionTyping();
  typing.set("cite");
  await page.viewport(1200, 900);
  await preloadHighlighter({ themes: Object.values(DEFAULT_THEMES), langs: ["markdown"] });
  const path = "/outside/review-subline.qmd";
  const contents = "Title\nFirst sentence. Keep the second sentence short.\n";
  await using screen = await render(preview(path, contents));

  await expect
    .element(screen.getByText("First sentence. Keep the second sentence short.", { exact: true }))
    .toBeVisible();
  const row = shadow(screen)!.querySelector<HTMLElement>('[data-line="2"]')!;
  const found = findTextNode(row, "second sentence");
  await selectDomRange(
    row,
    found.node,
    found.index,
    found.node,
    found.index + "second sentence".length,
  );

  const commentButton = page.getByRole("button", { name: "Add a comment" });
  await expect.element(commentButton).toBeVisible();
  await userEvent.keyboard("S");

  const input = screen.getByRole("textbox", {
    name: 'Comment on lines L2 · "second sentence"',
  });
  await expect.element(input).toHaveFocus();
  await expect.element(input).toHaveValue("S");
  await userEvent.keyboard("plit this clause.");
  await userEvent.click(screen.getByRole("button", { name: "Comment", exact: true }));

  const comments =
    useComposerDraftStore.getState().getComposerDraft(threadRef)?.reviewComments ?? [];
  expect(comments).toHaveLength(1);
  expect(comments[0]).toMatchObject({
    filePath: path,
    sectionId: `file:${path}`,
    startIndex: 1,
    endIndex: 1,
    rangeLabel: 'L2:26 · "second sentence"',
    diff: "second sentence",
    text: "Split this clause.",
    quote: {
      text: "second sentence",
    },
  });
  await vi.waitFor(() =>
    expect(highlightedText("t3-file-source-comment")).toEqual(["second sentence"]),
  );

  const titleRow = shadow(screen)!.querySelector<HTMLElement>('[data-line="1"]')!;
  const title = findTextNode(titleRow, "Title");
  const first = findTextNode(row, "First");
  await selectDomRange(titleRow, title.node, title.index + 2, first.node, first.index + 5);
  await userEvent.click(page.getByRole("button", { name: "Add a comment" }));
  await expect
    .element(screen.getByRole("textbox", { name: 'Comment on lines L1 to L2 · "tle First"' }))
    .toBeVisible();
  await vi.waitFor(() => expect(CSS.highlights.get("t3-file-source-comment-draft")?.size).toBe(1));

  await screen.unmount();
  await using reopened = await render(preview(path, contents));
  await expect.element(reopened.getByText("Split this clause.", { exact: true })).toBeVisible();
  const reopenedRow = shadow(reopened)!.querySelector<HTMLElement>('[data-line="2"]')!;
  const reopenedMatch = findTextNode(reopenedRow, "second sentence");
  await selectDomRange(
    reopenedRow,
    reopenedMatch.node,
    reopenedMatch.index,
    reopenedMatch.node,
    reopenedMatch.index + "second sentence".length,
  );
  await userEvent.click(page.getByRole("button", { name: "Quote selection in composer" }));
  expect(
    useComposerDraftStore.getState().getComposerDraft(threadRef)?.reviewComments,
  ).toMatchObject([
    { text: "Split this clause.", diff: "second sentence" },
    { text: "", diff: "First sentence. Keep the second sentence short.", rangeLabel: "L2" },
  ]);
  expect(reopened.container.querySelectorAll("[data-diff-comment-annotation]")).toHaveLength(1);
  expect(state.writeFile).not.toHaveBeenCalled();
});

it("creates subline comments from text selections in editable workspace source files", async () => {
  using _settings = setup(false);
  using typing = selectionTyping({ withProductionHooks: true });
  typing.set("cite");
  await page.viewport(1200, 900);
  await preloadHighlighter({ themes: Object.values(DEFAULT_THEMES), langs: ["typescript"] });
  const contents = "const retryCount = 3;\nconst timeoutMs = 5000;\n";
  await using screen = await render(
    <>
      <div data-preview-panel-mode="inline">{preview("src/config.ts", contents)}</div>
      <SidebarKeyboardHarness />
    </>,
  );

  const editor = screen.getByRole("textbox", { name: "src/config.ts" });
  await expect.element(editor).toBeVisible();
  await vi.waitFor(() =>
    expect(shadow(screen)?.querySelector('[data-line="1"]')?.textContent).toContain("retryCount"),
  );
  const commentButton = page.getByRole("button", { name: "Add a comment" });
  const input = screen.getByRole("textbox", {
    name: 'Comment on lines L1 · "retryCount"',
  });
  const selectRetryCount = async () => {
    await userEvent.click(editor);
    const row = shadow(screen)!.querySelector<HTMLElement>('[data-line="1"]')!;
    const found = findTextNode(row, "retryCount");
    await selectDomRange(
      row,
      found.node,
      found.index,
      found.node,
      found.index + "retryCount".length,
    );
    await expect.element(commentButton).toBeVisible();
  };
  const activeElement = () => shadow(screen)?.activeElement ?? document.activeElement!;
  const type = (target: EventTarget, key: string) => {
    const event = new KeyboardEvent("keydown", {
      key,
      bubbles: true,
      cancelable: true,
      composed: true,
    });
    target.dispatchEvent(event);
    return event.defaultPrevented;
  };
  const paste = (text: string) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", text);
    const event = new ClipboardEvent("paste", {
      clipboardData,
      bubbles: true,
      cancelable: true,
      composed: true,
    });
    activeElement().dispatchEvent(event);
    return event.defaultPrevented;
  };

  await selectRetryCount();
  await act(async () => {
    expect(activeElement()).toBe(editor.element());
    expect(type(activeElement(), "R")).toBe(true);
    // Target the new focus owner during the gap between the editor blur and comment mount.
    expect(activeElement()).not.toBe(editor.element());
    expect(type(activeElement(), "e")).toBe(true);
    expect(paste("name to ")).toBe(true);
    const unrelated = document.createElement("textarea");
    screen.container.append(unrelated);
    try {
      expect(type(unrelated, "X")).toBe(false);
    } finally {
      unrelated.remove();
    }
  });
  await expect.element(input).toHaveFocus();
  await expect.element(input).toHaveValue("Rename to ");
  await userEvent.keyboard("{Escape}");
  await expect.element(input).not.toBeInTheDocument();

  await selectRetryCount();
  await act(async () => {
    expect(activeElement()).toBe(editor.element());
    expect(paste("Rename to ")).toBe(true);
  });
  await expect.element(input).toHaveFocus();
  await expect.element(input).toHaveValue("Rename to ");
  await userEvent.keyboard("maxRetries.");
  await userEvent.click(screen.getByRole("button", { name: "Comment", exact: true }));

  const comments =
    useComposerDraftStore.getState().getComposerDraft(threadRef)?.reviewComments ?? [];
  expect(comments).toHaveLength(1);
  expect(comments[0]).toMatchObject({
    filePath: "src/config.ts",
    sectionId: "file:src/config.ts",
    startIndex: 0,
    endIndex: 0,
    rangeLabel: 'L1:7 · "retryCount"',
    diff: "retryCount",
    text: "Rename to maxRetries.",
    quote: {
      text: "retryCount",
    },
  });

  expect(state.optimistic).toBeNull();

  // The rest of the test exercises native editing, including pasting over selected text.
  typing.set("composer");
  const start = contents.indexOf("timeoutMs");
  const imported = buildSublineFileReviewComment({
    id: "imported-comment",
    filePath: "src/config.ts",
    sectionKind: "file",
    text: "Use seconds.",
    quote: createAssistantTextSelector(contents, start, start + "timeoutMs".length)!,
    contents,
    startLine: 2,
    endLine: 2,
  });
  await act(async () => {
    useComposerDraftStore
      .getState()
      .addReviewComment(threadRef, reviewCommentFromRecord(reviewCommentContextRecord(imported)));
  });
  await expect.element(screen.getByText("Use seconds.", { exact: true })).toBeVisible();
  await vi.waitFor(() =>
    expect(highlightedText("t3-file-source-comment").toSorted()).toEqual([
      "retryCount",
      "timeoutMs",
    ]),
  );
  await userEvent.click(screen.getByRole("button", { name: "Delete comment" }).nth(1));
  expect(
    useComposerDraftStore
      .getState()
      .getComposerDraft(threadRef)
      ?.reviewComments.map((comment) => comment.id),
  ).toEqual([comments[0]!.id]);
  expect(state.writeFile).not.toHaveBeenCalled();

  // A line inserted above moves the quote with the editor's line remap.
  await userEvent.click(editor);
  const lineStart = pointInRow(shadow(screen)!.querySelector<HTMLElement>('[data-line="1"]')!, 0);
  await act(async () => {
    const { node, offset } = lineStart;
    window.getSelection()?.setBaseAndExtent(node, offset, node, offset);
  });
  await userEvent.keyboard("{Enter}");
  await vi.waitFor(() => expect(state.optimistic?.contents).toBe(`\n${contents}`));
  await vi.waitFor(() =>
    expect(
      useComposerDraftStore.getState().getComposerDraft(threadRef)?.reviewComments[0],
    ).toMatchObject({ startIndex: 1, rangeLabel: 'L2:7 · "retryCount"', diff: "retryCount" }),
  );
  await vi.waitFor(() => expect(highlightedText("t3-file-source-comment")).toEqual(["retryCount"]));
  const stored = (id = comments[0]!.id) =>
    useComposerDraftStore
      .getState()
      .getComposerDraft(threadRef)
      ?.reviewComments.find((comment) => comment.id === id);
  const rowAt = (line: number) =>
    shadow(screen)!.querySelector<HTMLElement>(`[data-line="${line}"]`)!;

  await vi.waitFor(() => expect(state.replaces).toBeNull(), { timeout: 3_000 });

  // A change from outside replaces the editor's document but edits no quoted line by hand.
  const external = `\n${contents.replace("5000", "6000")}`;
  await act(async () => {
    state.optimistic = {
      relativePath: "src/config.ts",
      contents: external,
      truncated: false,
      byteLength: external.length,
    };
    for (const listener of state.listeners) listener();
  });
  await vi.waitFor(() => expect(rowAt(3).textContent).toContain("6000"));
  expect(stored()).toMatchObject({
    rangeLabel: 'L2:7 · "retryCount"',
    quote: { text: "retryCount" },
  });

  // A comment imported while open on the same line is not rebuilt by an unchanged-text edit.
  const constStart = external.indexOf("const retryCount");
  const sameLine = buildSublineFileReviewComment({
    id: "same-line-comment",
    filePath: "src/config.ts",
    sectionKind: "file",
    text: "Keep const.",
    quote: createAssistantTextSelector(external, constStart, constStart + "const".length)!,
    contents: external,
    startLine: 2,
    endLine: 2,
  });
  await act(async () => {
    useComposerDraftStore
      .getState()
      .addReviewComment(threadRef, reviewCommentFromRecord(reviewCommentContextRecord(sameLine)));
  });
  await expect.element(screen.getByText("Keep const.", { exact: true })).toBeVisible();

  // Pasting the same text over the quote still edits its line, so it becomes a line comment.
  await userEvent.click(editor);
  const word = [pointInRow(rowAt(2), 6), pointInRow(rowAt(2), 16)] as const;
  await act(async () => {
    window
      .getSelection()
      ?.setBaseAndExtent(word[0].node, word[0].offset, word[1].node, word[1].offset);
  });
  await userEvent.copy();
  await userEvent.paste();
  await vi.waitFor(() =>
    expect(stored()).toMatchObject({ rangeLabel: "L2", diff: "const retryCount = 3;" }),
  );
  expect(stored()?.quote).toBeUndefined();
  expect(state.optimistic?.contents).toBe(external);
  await vi.waitFor(() =>
    expect(stored(sameLine.id)).toMatchObject({ rangeLabel: "L2", diff: "const retryCount = 3;" }),
  );
  expect(stored(sameLine.id)?.quote).toBeUndefined();
  await expect.element(screen.getByText("Keep const.", { exact: true })).toBeVisible();

  // Deleting a quoted line leaves its comment on the line's old text, as for a line comment.
  const timeoutStart = external.indexOf("timeoutMs");
  const timeout = buildSublineFileReviewComment({
    id: "timeout-comment",
    filePath: "src/config.ts",
    sectionKind: "file",
    text: "Use seconds.",
    quote: createAssistantTextSelector(external, timeoutStart, timeoutStart + "timeoutMs".length)!,
    contents: external,
    startLine: 3,
    endLine: 3,
  });
  await act(async () => {
    useComposerDraftStore.getState().addReviewComment(threadRef, timeout);
  });
  await vi.waitFor(() => expect(highlightedText("t3-file-source-comment")).toEqual(["timeoutMs"]));
  await userEvent.click(editor);
  const timeoutLine = pointInRow(rowAt(3), 0);
  await act(async () => {
    window.getSelection()?.setBaseAndExtent(timeoutLine.node, 0, timeoutLine.node, 0);
  });
  await userEvent.keyboard("{Shift>}{ArrowDown}{/Shift}{Backspace}");
  await vi.waitFor(() => expect(state.optimistic?.contents).toBe("\nconst retryCount = 3;\n"));
  await vi.waitFor(() =>
    expect(stored(timeout.id)).toMatchObject({ rangeLabel: "L3", diff: "const timeoutMs = 6000;" }),
  );
  expect(stored(timeout.id)?.quote).toBeUndefined();
});

function pointInRow(row: HTMLElement, column: number): { node: Text; offset: number } {
  let remaining = column;
  const walker = row.ownerDocument.createTreeWalker(row, NodeFilter.SHOW_TEXT);
  for (let current = walker.nextNode(); current; current = walker.nextNode()) {
    const text = current as Text;
    if (remaining <= text.length) return { node: text, offset: remaining };
    remaining -= text.length;
  }
  throw new Error(`Row has no column ${column}`);
}

it("demotes an editable subline comment when an edit leaves only another occurrence", async () => {
  using _settings = setup(false);
  await page.viewport(1200, 900);
  await preloadHighlighter({ themes: Object.values(DEFAULT_THEMES), langs: ["typescript"] });
  const contents = "const a = x + x;\n";
  await using screen = await render(preview("src/a.ts", contents));

  const editor = screen.getByRole("textbox", { name: "src/a.ts" });
  await expect.element(editor).toBeVisible();
  await vi.waitFor(() =>
    expect(shadow(screen)?.querySelector('[data-line="1"]')?.textContent).toContain("x + x"),
  );
  await userEvent.click(editor);
  const row = () => shadow(screen)!.querySelector<HTMLElement>('[data-line="1"]')!;
  const second = [pointInRow(row(), 14), pointInRow(row(), 15)] as const;
  await selectDomRange(row(), second[0].node, second[0].offset, second[1].node, second[1].offset);
  await userEvent.click(page.getByRole("button", { name: "Add a comment" }));
  await screen.getByRole("textbox", { name: 'Comment on lines L1 · "x"' }).fill("Rename.");
  await userEvent.click(screen.getByRole("button", { name: "Comment", exact: true }));
  const stored = () => useComposerDraftStore.getState().getComposerDraft(threadRef)?.reviewComments;
  expect(stored()?.[0]?.rangeLabel).toBe('L1:15 · "x"');
  await vi.waitFor(() => expect(highlightedText("t3-file-source-comment")).toEqual(["x"]));

  // Select " + x" in the editor and delete it in one edit.
  await userEvent.click(editor);
  const from = pointInRow(row(), 11);
  const to = pointInRow(row(), 15);
  await act(async () => {
    window.getSelection()?.setBaseAndExtent(from.node, from.offset, to.node, to.offset);
  });
  await userEvent.keyboard("{Backspace}");
  await vi.waitFor(() => expect(state.optimistic?.contents).toBe("const a = x;\n"));

  await vi.waitFor(() =>
    expect(stored()?.[0]).toMatchObject({ rangeLabel: "L1", diff: "const a = x;" }),
  );
  expect(stored()?.[0]?.quote).toBeUndefined();
  await vi.waitFor(() => expect(highlightedText("t3-file-source-comment")).toEqual([]));
});

it("keeps a deleted quoted line's comment off the identical line that survives", async () => {
  using _settings = setup(false);
  await page.viewport(1200, 900);
  await preloadHighlighter({ themes: Object.values(DEFAULT_THEMES), langs: ["typescript"] });
  const contents = "same();\nsame();\n";
  await using screen = await render(preview("src/a.ts", contents));
  const editor = screen.getByRole("textbox", { name: "src/a.ts" });
  await expect.element(editor).toBeVisible();
  const quoted = (id: string, text: string, line: number) => {
    const start = contents.indexOf("same", (line - 1) * "same();\n".length);
    return buildSublineFileReviewComment({
      id,
      filePath: "src/a.ts",
      sectionKind: "file",
      text,
      quote: createAssistantTextSelector(contents, start, start + "same".length)!,
      contents,
      startLine: line,
      endLine: line,
    });
  };
  await act(async () => {
    const store = useComposerDraftStore.getState();
    store.addReviewComment(threadRef, quoted("first", "First.", 1));
    store.addReviewComment(threadRef, quoted("second", "Second.", 2));
  });
  await expect.element(screen.getByText("First.", { exact: true })).toBeVisible();
  await expect.element(screen.getByText("Second.", { exact: true })).toBeVisible();
  const stored = (id: string) =>
    useComposerDraftStore
      .getState()
      .getComposerDraft(threadRef)
      ?.reviewComments.find((comment) => comment.id === id);

  // Delete the first line, whose text the surviving second line repeats.
  await userEvent.click(editor);
  const lineStart = pointInRow(shadow(screen)!.querySelector<HTMLElement>('[data-line="1"]')!, 0);
  await act(async () => {
    window.getSelection()?.setBaseAndExtent(lineStart.node, 0, lineStart.node, 0);
  });
  await userEvent.keyboard("{Shift>}{ArrowDown}{/Shift}{Backspace}");
  await vi.waitFor(() => expect(state.optimistic?.contents).toBe("same();\n"));

  await vi.waitFor(() =>
    expect(stored("first")).toMatchObject({ rangeLabel: "L1", diff: "same();" }),
  );
  expect(stored("first")?.quote).toBeUndefined();
  expect(stored("second")).toMatchObject({
    startIndex: 0,
    rangeLabel: 'L1:1 · "same"',
    quote: { text: "same" },
  });
  await expect.element(screen.getByText("Second.", { exact: true })).toBeVisible();
  await expect.element(screen.getByText("First.", { exact: true })).not.toBeInTheDocument();

  // Removing the deleted line's comment frees its id: importing it again shows it.
  await act(async () => {
    useComposerDraftStore.getState().removeReviewComment(threadRef, "first");
  });
  await act(async () => {
    useComposerDraftStore.getState().addReviewComment(
      threadRef,
      buildSublineFileReviewComment({
        id: "first",
        filePath: "src/a.ts",
        sectionKind: "file",
        text: "First again.",
        quote: createAssistantTextSelector("same();\n", 0, "same".length)!,
        contents: "same();\n",
        startLine: 1,
        endLine: 1,
      }),
    );
  });
  await expect.element(screen.getByText("First again.", { exact: true })).toBeVisible();
});

it("keeps quotes through an external refresh of a file with mixed line endings", async () => {
  using _settings = setup(false);
  await page.viewport(1200, 900);
  await preloadHighlighter({ themes: Object.values(DEFAULT_THEMES), langs: ["typescript"] });
  const lines = ["const retryCount = 3;", "const timeoutMs = 5000;", "const done = true;"];
  const contents = `${lines[0]}\r\n${lines[1]}\n${lines[2]}\n`;
  await using screen = await render(preview("src/config.ts", contents));
  const editor = screen.getByRole("textbox", { name: "src/config.ts" });
  await expect.element(editor).toBeVisible();
  await vi.waitFor(() =>
    expect(shadow(screen)?.querySelector('[data-line="2"]')?.textContent).toContain("timeoutMs"),
  );
  const quoted = (id: string, word: string, line: number) => {
    const start = contents.indexOf(word);
    return buildSublineFileReviewComment({
      id,
      filePath: "src/config.ts",
      sectionKind: "file",
      text: `Rename ${word}.`,
      quote: createAssistantTextSelector(contents, start, start + word.length)!,
      contents,
      startLine: line,
      endLine: line,
    });
  };
  await act(async () => {
    const store = useComposerDraftStore.getState();
    store.addReviewComment(threadRef, quoted("retry", "retryCount", 1));
    store.addReviewComment(threadRef, quoted("timeout", "timeoutMs", 2));
  });
  await expect.element(screen.getByText("Rename timeoutMs.", { exact: true })).toBeVisible();
  const stored = (id: string) =>
    useComposerDraftStore
      .getState()
      .getComposerDraft(threadRef)
      ?.reviewComments.find((comment) => comment.id === id);
  const rowAt = (line: number) =>
    shadow(screen)!.querySelector<HTMLElement>(`[data-line="${line}"]`)!;
  const typeAt = async (line: number, column: number, keys: string) => {
    await userEvent.click(editor);
    const point = pointInRow(rowAt(line), column);
    await act(async () => {
      window.getSelection()?.setBaseAndExtent(point.node, point.offset, point.node, point.offset);
    });
    await userEvent.keyboard(keys);
  };

  // The first user edit on the mixed file is an edit: it demotes the quote on its line.
  await typeAt(1, lines[0]!.length, " ");
  await vi.waitFor(() =>
    expect(stored("retry")).toMatchObject({ rangeLabel: "L1", diff: `${lines[0]} ` }),
  );
  expect(stored("timeout")).toMatchObject({ rangeLabel: 'L2:7 · "timeoutMs"' });

  // Let the intentional edit save before simulating a later external change.
  await vi.waitFor(() => expect(state.writeFile).toHaveBeenCalledTimes(1), { timeout: 3_000 });
  await vi.waitFor(() => expect(state.replaces).toBeNull(), { timeout: 3_000 });
  expect(state.writeFile).toHaveBeenCalledWith(
    expect.objectContaining({
      input: expect.objectContaining({ ifRevisions: [fileContentRevision(contents)] }),
    }),
  );
  state.writeFile.mockClear();

  // A refresh from disk with mixed line endings edits no quoted line by hand.
  const external = `${lines[0]} \r\n${lines[1]}\nconst done = false;\n`;
  await act(async () => {
    state.optimistic = {
      relativePath: "src/config.ts",
      contents: external,
      truncated: false,
      byteLength: external.length,
    };
    for (const listener of state.listeners) listener();
  });
  await vi.waitFor(() => expect(rowAt(3).textContent).toContain("false"));
  expect(stored("timeout")).toMatchObject({
    rangeLabel: 'L2:7 · "timeoutMs"',
    quote: { text: "timeoutMs" },
  });

  // A user edit after the refresh still demotes the quote on its line.
  await typeAt(2, lines[1]!.length, " ");
  await vi.waitFor(() => expect(stored("timeout")).toMatchObject({ rangeLabel: "L2" }));
  expect(stored("timeout")?.quote).toBeUndefined();
  // An external refresh does not itself write; the only save is the second intentional edit.
  await vi.waitFor(() => expect(state.writeFile).toHaveBeenCalledTimes(1), { timeout: 3_000 });
  expect(state.writeFile).toHaveBeenCalledWith(
    expect.objectContaining({
      input: expect.objectContaining({
        ifRevisions: [fileContentRevision(external)],
        contents: expect.stringMatching(
          /^const retryCount = 3; \r?\nconst timeoutMs = 5000; \r?\nconst done = false;\r?\n$/,
        ),
      }),
    }),
  );
});

it("uses the file selection pointer only for the mouseup that schedules it", async () => {
  const element = document.createElement("div");
  document.body.append(element);
  const onSelection = vi.fn();
  const observer = observeFileSelectionActions({
    element,
    onSelection,
    onDismiss: vi.fn(),
    restoreAfterScroll: true,
  });
  const mouseUpAt = (clientX: number) =>
    element.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, clientX, clientY: 28 }));
  try {
    element.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, isPrimary: true }));
    mouseUpAt(42);
    mouseUpAt(99);
    await vi.waitFor(() => expect(onSelection).toHaveBeenLastCalledWith({ x: 42, y: 28 }));

    element.dispatchEvent(new Event("scroll"));
    await vi.waitFor(() => expect(onSelection).toHaveBeenLastCalledWith(null));

    observer.dispose();
    element.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, isPrimary: true }));
    mouseUpAt(50);
    expect(observer.pending).toBe(false);
  } finally {
    observer.dispose();
    element.remove();
  }
});
