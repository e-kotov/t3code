import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import {
  BUILT_IN_BROWSER_PROFILES,
  DEFAULT_BROWSER_PROFILE_ID,
} from "@t3tools/contracts/browserProfile";
import {
  DEFAULT_PREVIEW_APPEARANCE,
  DEFAULT_PREVIEW_ZOOM_FACTOR,
  FILL_PREVIEW_VIEWPORT,
} from "@t3tools/contracts/preview";
import { type ComponentProps, type Ref, useEffect, useImperativeHandle, createRef } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import "~/index.css";
import { act, render } from "../../../test/render";

import type { PreviewableServer } from "./useDiscoveredLocalServers";

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(async (_tabId: string, _url: string): Promise<void> => undefined),
  serverNavigate: vi.fn((_url: string) => {}),
  serverControl: null as ((control: { controller: "you" } | null) => void) | null,
  recents: [] as Array<{ url: string; lastVisitedAt: number; title?: string }>,
  rememberPreviewUrl: vi.fn(),
  readPreparedConnection: vi.fn(() => ({ httpBaseUrl: "http://172.25.85.75:3773" })),
  readEnvironmentScope: vi.fn((_environmentId?: unknown, _scope?: unknown) => true),
  setAnnotationSendEnabled: vi.fn(async (_tabId: string, _enabled: boolean): Promise<void> => {}),
  cancelPickElement: vi.fn(async (_tabId: string) => undefined),
  openPictureInPicture: vi.fn(async (_tabId: string): Promise<void> => undefined),
  closePictureInPicture: vi.fn(async (_tabId: string): Promise<void> => undefined),
  pickElement: vi.fn(),
  addPreviewAnnotation: vi.fn(),
  addImage: vi.fn(),
  pictureInPicture: false,
  showEmptyState: false,
  idleServerTab: false,
  idleDesktopTab: false,
  idleDesktopOverlay: false,
  loading: false,
  unreachableDesktopOverlay: false,
  nativeServerTab: false,
  streamedServerTab: false,
  serverEpoch: null as string | null,
  servers: [] as PreviewableServer[],
  recordingTabIds: new Set<string>(),
  recordingRuntimeTabId: null as string | null,
  recordVisitForThread: vi.fn(),
  captureScreenshot: vi.fn(),
  stopBrowserRecording: vi.fn(),
  readArtifact: vi.fn(async (_path: string) => new Uint8Array([1, 2, 3])),
}));

const STUB_BROWSER_DEFAULTS = {
  viewport: FILL_PREVIEW_VIEWPORT,
  zoomFactor: DEFAULT_PREVIEW_ZOOM_FACTOR,
  appearance: DEFAULT_PREVIEW_APPEARANCE,
  autoShowFloatingPreview: true,
  profiles: BUILT_IN_BROWSER_PROFILES,
  profileId: DEFAULT_BROWSER_PROFILE_ID,
};

// The desktop bridge only exists inside Electron; the view reads it once at import.
vi.mock(import("./previewBridge"), async (original) => ({
  ...(await original()),
  previewBridge: {
    navigate: mocks.navigate,
    pickElement: mocks.pickElement,
    captureScreenshot: mocks.captureScreenshot,
    readArtifact: mocks.readArtifact,
    revealArtifact: vi.fn(async () => undefined),
    annotationVoice: { onEvent: () => () => {}, update: async () => {} },
    setAnnotationSendEnabled: mocks.setAnnotationSendEnabled,
    cancelPickElement: mocks.cancelPickElement,
    refresh: vi.fn(async () => undefined),
    goBack: vi.fn(async () => undefined),
    goForward: vi.fn(async () => undefined),
    hardReload: vi.fn(async () => undefined),
    openDevTools: vi.fn(async () => undefined),
    setColorScheme: vi.fn(async () => undefined),
    zoomIn: vi.fn(async () => undefined),
    zoomOut: vi.fn(async () => undefined),
    resetZoom: vi.fn(async () => undefined),
    clearCookies: vi.fn(async () => undefined),
    clearCache: vi.fn(async () => undefined),
    pictureInPicture: {
      open: mocks.openPictureInPicture,
      close: mocks.closePictureInPicture,
    },
    findInPage: vi.fn(async () => undefined),
    stopFindInPage: vi.fn(async () => undefined),
    onFindResult: vi.fn(() => () => undefined),
  } as never,
}));
vi.mock(import("~/browserHistoryStore"), async (original) => ({
  ...(await original()),
  recordVisitForThread: mocks.recordVisitForThread,
  useThreadRecentHistory: () => mocks.recents,
}));
vi.mock(import("~/state/session"), async (original) => ({
  ...(await original()),
  readPreparedConnection: mocks.readPreparedConnection as never,
  readEnvironmentScope: mocks.readEnvironmentScope,
  useEnvironmentScope: mocks.readEnvironmentScope,
}));
vi.mock(import("~/browser/browserDefaults"), async (original) => ({
  ...(await original()),
  useBrowserDefaults: () => STUB_BROWSER_DEFAULTS,
  getBrowserDefaults: () => STUB_BROWSER_DEFAULTS,
}));
vi.mock(import("~/previewStateStore"), async (original) => ({
  ...(await original()),
  rememberPreviewUrl: mocks.rememberPreviewUrl,
  useThreadPreviewState: (() => ({
    activeTabId: "tab-1",
    serverEpoch: mocks.serverEpoch,
    desktopByTabId: {
      "tab-1": {
        hasWebContents: true,
        navStatus: mocks.idleDesktopOverlay
          ? { _tag: "Idle" }
          : mocks.unreachableDesktopOverlay
            ? {
                _tag: "LoadFailed",
                url: "http://example.com/",
                title: "",
                code: -2,
                description: "ERR_FAILED",
              }
            : { _tag: "Success", url: "http://example.com/", title: "Example" },
        canGoBack: false,
        canGoForward: false,
        loading: mocks.loading,
        zoomFactor: 1,
        pictureInPicture: mocks.pictureInPicture,
        colorScheme: "system",
        audioMuted: false,
        audible: false,
        controller: "none",
      },
    },
    recentlySeenUrls: [],
    sessions: mocks.showEmptyState
      ? {}
      : mocks.idleServerTab || mocks.idleDesktopTab
        ? {
            "tab-1": {
              threadId: "thread-1",
              tabId: "tab-1",
              runtime: mocks.idleDesktopTab ? "desktop" : "server",
              navStatus: { _tag: "Idle" },
              canGoBack: false,
              canGoForward: false,
              updatedAt: "2026-07-13T00:00:00.000Z",
            },
          }
        : {
            "tab-1": {
              threadId: "thread-1",
              tabId: "tab-1",
              runtime: mocks.nativeServerTab || mocks.streamedServerTab ? "server" : "desktop",
              navStatus: { _tag: "Success", url: "http://example.com/", title: "Example" },
              canGoBack: false,
              canGoForward: false,
              updatedAt: "2026-07-13T00:00:00.000Z",
            },
          },
  })) as never,
}));
vi.mock(import("~/connection/catalog"), async (original) => {
  const { Atom } = await import("effect/reactivity");
  const actual = await original();
  const catalogValueAtom = Atom.make({
    isReady: true,
    entries: new Map([[EnvironmentId.make("environment-1"), { target: { label: "WSL" } }]]),
  });
  return {
    ...actual,
    environmentCatalog: {
      ...actual.environmentCatalog,
      catalogValueAtom: catalogValueAtom as never,
    },
  };
});
vi.mock(import("~/state/environments"), async (original) => ({
  ...(await original()),
  useEnvironmentHttpBaseUrl: () => "http://172.25.85.75:3773",
  usePrimaryEnvironmentId: () => null,
}));
vi.mock(import("~/browser/browserRecording"), async (original) => ({
  ...(await original()),
  findActiveBrowserRecordingRuntimeTabId: () => mocks.recordingRuntimeTabId,
  useActiveBrowserRecordingTabIds: () => mocks.recordingTabIds,
  stopBrowserRecording: mocks.stopBrowserRecording,
}));
vi.mock(import("./useDiscoveredLocalServers"), async (original) => ({
  ...(await original()),
  useDiscoveredLocalServers: () => mocks.servers,
}));
vi.mock(import("./usePreviewSession"), async (original) => ({
  ...(await original()),
  usePreviewSession: () => {},
}));

// Capture toasts belong to the capture's thread and only render while it is open.
vi.mock(import("~/hooks/useThreadRouteTarget"), async (original) => ({
  ...(await original()),
  useThreadRouteTarget: () => ({
    kind: "server" as const,
    threadRef: { environmentId: "environment-1", threadId: "thread-1" } as never,
  }),
}));

vi.mock(import("~/browser/previewRuntime"), async (original) => ({
  ...(await original()),
  useRendersServerTabNatively: () => mocks.nativeServerTab,
}));

vi.mock(import("~/browser/browserViewportActions"), { spy: true });
// The real surface opens a preview stream to the server; only its box matters here.
vi.mock(import("~/browser/ServerBrowserSurface"), async (original) => ({
  ...(await original()),
  ServerBrowserSurface: ((props: {
    className?: string;
    onControl?: (control: { controller: "you" } | null) => void;
    ref?: Ref<{ navigate: (url: string) => void }>;
  }) => {
    useImperativeHandle(props.ref, () => ({ navigate: mocks.serverNavigate }), []);
    useEffect(() => {
      mocks.serverControl = props.onControl ?? null;
      return () => {
        mocks.serverControl = null;
      };
    }, [props.onControl]);
    return <div data-testid="server-browser-surface" className={props.className} />;
  }) as never,
}));

import { useComposerDraftStore } from "~/composerDraftStore";
import { useBrowserPointerStore } from "~/browser/browserPointerStore";
import { previewRuntimeTabId } from "~/browser/previewRuntimeTabId";
import { usePreviewMiniPlayerStore } from "~/previewMiniPlayerStore";
import { PreviewView } from "./PreviewView";
import { dispatchPreviewAction } from "./previewActionBus";
import { PreviewChromeRow } from "./PreviewChromeRow";
import { RightPanelSheet } from "../RightPanelSheet";
import { ToastProvider } from "~/components/ui/toast";
import { ComposerHandleContext } from "~/composerHandleContext";
import type { ChatComposerHandle } from "../chat/ChatComposer";

const TEST_THREAD_REF = {
  environmentId: EnvironmentId.make("environment-1"),
  threadId: ThreadId.make("thread-1"),
} as const;
const TEST_RUNTIME_TAB_ID = previewRuntimeTabId(TEST_THREAD_REF, null, "tab-1");

function view(onSendAnnotation?: ComponentProps<typeof PreviewView>["onSendAnnotation"]) {
  return (
    <PreviewView
      threadRef={TEST_THREAD_REF}
      tabId="tab-1"
      visible
      {...(onSendAnnotation ? { onSendAnnotation } : {})}
    />
  );
}

// The mocked modules and stores are shared by the whole file, so every test starts by
// resetting them.
function setup() {
  vi.clearAllMocks();
  mocks.readEnvironmentScope.mockReset().mockReturnValue(true);
  mocks.setAnnotationSendEnabled.mockReset().mockResolvedValue(undefined);
  mocks.pickElement.mockReset();
  mocks.pictureInPicture = false;
  mocks.showEmptyState = false;
  mocks.idleServerTab = false;
  mocks.idleDesktopTab = false;
  mocks.idleDesktopOverlay = false;
  mocks.loading = false;
  mocks.unreachableDesktopOverlay = false;
  mocks.nativeServerTab = false;
  mocks.streamedServerTab = false;
  mocks.serverEpoch = null;
  mocks.servers = [];
  mocks.recents = [];
  mocks.serverControl = null;
  mocks.recordingTabIds = new Set();
  mocks.recordingRuntimeTabId = null;
  useComposerDraftStore.setState({
    addPreviewAnnotation: mocks.addPreviewAnnotation,
    addImage: mocks.addImage,
  });
  usePreviewMiniPlayerStore.setState({ byThreadKey: {} });
  useBrowserPointerStore.setState({ byTabId: {} });
}

describe("PreviewView", () => {
  const savedCapture = (kind: "screenshot" | "recording", sizeBytes = 3) => {
    const artifact =
      kind === "screenshot"
        ? { id: "shot", path: "/artifacts/shot.png", mimeType: "image/png", sizeBytes }
        : { id: "clip", path: "/artifacts/clip.webm", mimeType: "video/webm", sizeBytes };
    if (kind === "recording") {
      mocks.recordingRuntimeTabId = TEST_RUNTIME_TAB_ID;
      mocks.stopBrowserRecording.mockResolvedValue(artifact);
    } else {
      mocks.captureScreenshot.mockResolvedValue(artifact);
    }
    return artifact;
  };

  const renderWithComposer = (handle: Partial<ChatComposerHandle>) =>
    render(
      <ComposerHandleContext value={{ current: handle as ChatComposerHandle }}>
        <ToastProvider timeout={0}>{view()}</ToastProvider>
      </ComposerHandleContext>,
    );

  it.each([
    { kind: "screenshot", capture: "Capture screenshot", saved: "Screenshot saved" },
  ] as const)("stages a saved $kind in its chat from Attach to chat", async (capture) => {
    setup();
    const artifact = savedCapture(capture.kind);
    const attachFilesToThread = vi.fn(async (_threadRef: unknown, _files: File[]) => true);
    const attachmentLimitFor = vi.fn(() => ({ maxBytes: 1024, indirectRoute: null }));
    await using _screen = await renderWithComposer({ attachFilesToThread, attachmentLimitFor });
    await userEvent.click(page.getByRole("button", { name: capture.capture }));
    await expect.element(page.getByText(capture.saved)).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Copy path" })).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Copy image" })).not.toBeInTheDocument();
    await userEvent.click(page.getByRole("button", { name: "Attach to chat" }));

    await vi.waitFor(() => expect(attachFilesToThread).toHaveBeenCalledOnce());
    expect(attachmentLimitFor).toHaveBeenCalledWith(TEST_THREAD_REF, {
      name: artifact.path.slice(11),
      type: artifact.mimeType,
    });
    expect(mocks.readArtifact).toHaveBeenCalledWith(artifact.id, 1024);
    const [threadRef, [file]] = attachFilesToThread.mock.calls[0]!;
    expect(threadRef).toBe(TEST_THREAD_REF);
    expect(file).toMatchObject({ name: artifact.path.slice(11), type: artifact.mimeType, size: 3 });

    attachmentLimitFor.mockReturnValue(null as never);
    await userEvent.click(page.getByRole("button", { name: "Attach to chat" }));
    await expect
      .element(page.getByText("Open the chat this capture came from and try again."))
      .toBeVisible();
    expect(mocks.readArtifact).toHaveBeenCalledOnce();
  });

  it("keeps idle server cards disabled until the current tab grants control", async () => {
    setup();
    mocks.idleServerTab = true;
    mocks.recents = [
      {
        url: "https://recent.example.test/",
        title: "Recent site",
        lastVisitedAt: 1_700_000_000_000,
      },
    ];
    mocks.servers = [
      {
        host: "127.0.0.1",
        port: 4100,
        url: "http://127.0.0.1:4100/",
        requestedUrl: "http://127.0.0.1:4100/",
        processName: "Local app",
        pid: null,
        terminal: null,
        source: "scanner",
      },
    ];
    await using screen = await render(view());
    const recent = screen.getByRole("button", { name: /Recent site/ });
    const local = screen.getByRole("button", { name: /Local app/ });
    await expect.element(recent).toBeDisabled();
    await expect.element(local).toBeDisabled();
    const recentButton = recent.element();
    const localButton = local.element();
    if (
      !(recentButton instanceof HTMLButtonElement) ||
      !(localButton instanceof HTMLButtonElement)
    ) {
      throw new Error("Expected native preview buttons");
    }
    recentButton.click();
    localButton.click();
    expect(mocks.serverNavigate).not.toHaveBeenCalled();
    expect(mocks.navigate).not.toHaveBeenCalled();
    expect(mocks.recordVisitForThread).not.toHaveBeenCalled();

    await act(async () => mocks.serverControl?.({ controller: "you" }));
    await expect.element(recent).toBeEnabled();
    await expect.element(local).toBeEnabled();
    await userEvent.click(recent);
    expect(mocks.serverNavigate).toHaveBeenCalledWith("https://recent.example.test/");
    await vi.waitFor(() =>
      expect(mocks.recordVisitForThread).toHaveBeenCalledWith(
        TEST_THREAD_REF,
        "https://recent.example.test/",
      ),
    );

    await act(async () => mocks.serverControl?.(null));
    await expect.element(recent).toBeDisabled();
    mocks.idleServerTab = false;
    mocks.idleDesktopTab = true;
    mocks.idleDesktopOverlay = true;
    await screen.rerender(view());
    await expect.element(local).toBeEnabled();
  });

  it.each(["desktop", "server"] as const)(
    "offers Open in system browser only when the %s tab has a URL",
    async (runtime) => {
      setup();
      mocks.idleDesktopTab = runtime === "desktop";
      mocks.idleDesktopOverlay = runtime === "desktop";
      mocks.idleServerTab = runtime === "server";
      await using screen = await render(view());
      const external = page.getByRole("button", { name: "Open in system browser" });
      await expect.element(external).not.toBeInTheDocument();

      mocks.idleDesktopTab = false;
      mocks.idleDesktopOverlay = false;
      mocks.idleServerTab = false;
      mocks.streamedServerTab = runtime === "server";
      await screen.rerender(view());
      await expect.element(external).toBeInTheDocument();
    },
  );

  it("disables Float preview over chat on an idle server tab until a page loads", async () => {
    setup();
    mocks.idleServerTab = true;
    await using screen = await render(view());
    await expect
      .element(page.getByRole("button", { name: "Float preview over chat" }))
      .toBeDisabled();

    mocks.idleServerTab = false;
    mocks.streamedServerTab = true;
    await screen.rerender(view());
    await expect
      .element(page.getByRole("button", { name: "Float preview over chat" }))
      .toBeEnabled();
  });

  it("keeps Stop recording enabled when the recorded page fails", async () => {
    setup();
    mocks.unreachableDesktopOverlay = true;
    mocks.recordingRuntimeTabId = TEST_RUNTIME_TAB_ID;
    mocks.recordingTabIds = new Set([TEST_RUNTIME_TAB_ID]);
    await using _screen = await render(view());

    await expect.element(page.getByRole("button", { name: "Stop recording" })).toBeEnabled();
  });
});

it("selects the address for the current preview window without navigating", async () => {
  setup();
  await using screen = await render(view());
  const field = screen.getByRole("textbox", { name: "Search or enter URL" });
  await expect.element(field).toHaveValue("http://example.com/");
  const input = field.element() as HTMLInputElement;
  input.blur();
  input.setSelectionRange(2, 2);
  const otherWindow = document.body.appendChild(document.createElement("iframe"));
  try {
    await act(() => dispatchPreviewAction("focus-url", otherWindow.contentWindow!));
    expect(input.ownerDocument.activeElement).not.toBe(input);
    expect(input.selectionStart).toBe(2);
    expect(input.selectionEnd).toBe(2);
    await act(() => dispatchPreviewAction("focus-url"));
    await expect.element(field).toHaveFocus();
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe(input.value.length);
    expect(input.value).toBe("http://example.com/");
    // Focus alone already selects on entry; exercise Ctrl-L while the address is already focused.
    await userEvent.fill(field, "new.example");
    input.setSelectionRange(2, 4);
    await act(() => dispatchPreviewAction("focus-url"));
    expect(input.ownerDocument.activeElement).toBe(input);
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe(input.value.length);
    expect(input.value).toBe("new.example");
    expect(mocks.navigate).not.toHaveBeenCalled();
    expect(mocks.serverNavigate).not.toHaveBeenCalled();
  } finally {
    otherWindow.remove();
  }
});

it("cancels the URL edit without dismissing the right panel sheet", async () => {
  setup();
  const close = vi.fn();
  const submit = vi.fn();
  const stop = vi.fn();
  const url = "https://example.test/loaded";
  await using _screen = await render(
    <RightPanelSheet open animationDurationMs={0} onClose={close}>
      <PreviewChromeRow
        url={url}
        loading
        canGoBack={false}
        canGoForward={false}
        refreshDisabled={false}
        urlInputRef={createRef<HTMLInputElement>()}
        onBack={() => {}}
        onForward={() => {}}
        onRefresh={() => {}}
        onStopLoading={stop}
        onSubmit={submit}
      />
    </RightPanelSheet>,
  );
  const input = page.getByRole("textbox", { name: "Search or enter URL" });
  await userEvent.fill(input, "unsubmitted.example");
  for (const composition of [
    { isComposing: true, keyCode: 27 },
    { isComposing: false, keyCode: 229 },
  ]) {
    const event = new KeyboardEvent("keydown", {
      key: "Escape",
      ...composition,
      bubbles: true,
      cancelable: true,
    });
    await act(() => void input.element().dispatchEvent(event));
    expect(event.defaultPrevented).toBe(false);
    await expect.element(input).toHaveValue("unsubmitted.example");
    await expect.element(input).toHaveFocus();
    expect(close).not.toHaveBeenCalled();
  }
  await userEvent.keyboard("{Escape}");
  expect(close).not.toHaveBeenCalled();
  expect(stop).not.toHaveBeenCalled();
  expect(submit).not.toHaveBeenCalled();
  await expect.element(input).toHaveValue(url);
  expect(document.activeElement).not.toBe(input.element());
  await userEvent.keyboard("{Escape}");
  expect(close).toHaveBeenCalledOnce();
});
