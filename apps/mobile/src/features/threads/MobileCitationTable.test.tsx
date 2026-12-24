import { act, useImperativeHandle, type ReactNode, type Ref } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, onTestFinished, vi } from "vite-plus/test";

type Message = Parameters<NonNullable<import("react-native-webview").WebViewProps["onMessage"]>>[0];
type MenuAction = Parameters<
  NonNullable<import("react-native-webview").WebViewProps["onCustomMenuSelection"]>
>[0];
type MockWebViewProps = Pick<
  import("react-native-webview").WebViewProps,
  "menuItems" | "onCustomMenuSelection" | "onMessage" | "onShouldStartLoadWithRequest"
> & {
  readonly ref: Ref<{ injectJavaScript: (script: string) => void }>;
  readonly source: { html: string };
};

const webview = vi.hoisted(() => ({
  props: null as MockWebViewProps | null,
  injectJavaScript: vi.fn(),
}));
const copy = vi.hoisted(() => vi.fn());

vi.mock("react-native", () => ({
  useWindowDimensions: () => ({ fontScale: 1 }),
  Platform: { OS: "android" },
  Pressable: (props: { readonly children?: ReactNode; readonly onPress?: () => void }) => (
    <button type="button" onClick={props.onPress}>
      {props.children}
    </button>
  ),
  View: (props: {
    readonly children?: ReactNode;
    readonly ref?: Ref<{ measureInWindow: (callback: (x: number, y: number) => void) => void }>;
  }) => {
    useImperativeHandle(props.ref, () => ({ measureInWindow: (callback) => callback(0, 100) }), []);
    return <div>{props.children}</div>;
  },
}));
vi.mock("react-native-webview", () => ({
  WebView: (props: MockWebViewProps) => {
    useImperativeHandle(props.ref, () => ({ injectJavaScript: webview.injectJavaScript }), []);
    webview.props = props;
    return null;
  },
}));
vi.mock("../../lib/useUniwindTheme", () => ({
  useUniwindTheme: () => ({ "--color-focus": "#55f" }),
}));
vi.mock("../../lib/copyTextWithHaptic", () => ({ copyTextWithHaptic: copy }));
vi.mock("../../components/ui/Dialog", () => ({ alert: vi.fn() }));
vi.mock("../../components/ui/AppText", () => ({
  AppText: (props: { readonly children?: ReactNode }) => <span>{props.children}</span>,
}));

vi.mock("../../native/SelectableMarkdownText", () => ({
  SelectableMarkdownText: () => null,
}));
vi.mock("../read-aloud/ReadAloudMarkdownText", () => ({ ReadAloudMarkdownText: () => null }));
const nativeHighlight = vi.hoisted(() => vi.fn());
vi.mock("expo", () => ({
  requireOptionalNativeModule: () => ({}),
  requireNativeView: () => (props: { targetJson: string }) => {
    nativeHighlight(props.targetJson);
    return null;
  },
}));
vi.mock("react-native-reanimated", () => ({
  default: { View: ({ children }: { children?: ReactNode }) => <div>{children}</div> },
}));

import type { AssistantCitation } from "@t3tools/contracts/assistantCitations";
import { EnvironmentId, MessageId, ThreadId } from "@t3tools/contracts/baseSchemas";
import {
  expandAssistantCitationsForProvider,
  serializeAssistantCitation,
} from "@t3tools/shared/assistantCitations";
import { MobileCitationTable, type MobileCitationTableProps } from "./MobileCitationTable";
import { AssistantCitationPassage } from "./AssistantCitationPassage";
import {
  AssistantMarkdownTableSegment,
  MobileCitationTableScope,
} from "./MobileCitationTableScope";

const style = {
  color: "#222",
  strongColor: "#222",
  mutedColor: "#888",
  linkColor: "#333",
  inlineCodeColor: "#222",
  codeColor: "#444",
  codeBackgroundColor: "#f8f8f8",
  codeBlockBackgroundColor: "#f8f8f8",
  fileTextColor: "#222",
  quoteMarkerColor: "#888",
  dividerColor: "#aaa",
  fontSize: 16,
  lineHeight: 24,
  fontFamily: "system",
  headingFontFamily: "system",
  boldFontFamily: "system",
  monoFontFamily: "mono",
};
const props = {
  rows: [
    [
      { text: "One", start: 0, end: 3 },
      { text: "Two", start: 4, end: 7 },
    ],
  ],
  text: "One\nTwo",
  markdown: "| One | Two |\n| --- | --- |",
  textStyle: style,
  highlight: null,
} satisfies MobileCitationTableProps;

function mount() {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  webview.injectJavaScript.mockClear();
  copy.mockClear();
  const root = createRoot(document.createElement("div"));
  onTestFinished(() => {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  });
  return (extra: Partial<MobileCitationTableProps> = {}) =>
    act(() => root.render(<MobileCitationTable {...props} {...extra} />));
}

function tokenFrom(native = webview.props!) {
  return native.source.html.match(/nonce="([^"]+)"/)![1]!;
}

function send(payload: object, native = webview.props!, token = tokenFrom(native)) {
  act(() =>
    native.onMessage?.({
      nativeEvent: { data: JSON.stringify({ ...payload, token }) },
    } as Message),
  );
}

it("takes the exact offsets from the latest native Cite action and preserves selected Copy", () => {
  const render = mount();
  const cite = vi.fn();
  render({ onCiteRange: cite });
  send({ kind: "height", height: 100 });
  const native = webview.props!;
  expect(native).not.toHaveProperty("dataDetectorTypes");
  const [citeItem, copyItem] = native.menuItems!;
  expect(citeItem?.label).toBe("Cite");
  expect(copyItem?.label).toBe("Copy");
  const select = (key: string) =>
    act(() =>
      native.onCustomMenuSelection?.({
        nativeEvent: { key, selectedText: "ne Two" },
      } as MenuAction),
    );
  select(citeItem!.key);
  select(citeItem!.key);
  expect(webview.injectJavaScript).toHaveBeenLastCalledWith(
    'window.__t3MobileTableCapture?.(2,"ne Two");true;',
  );
  send({ kind: "selection", requestId: 1, start: 1, end: 7 });
  send({ kind: "selection", requestId: 2, start: 1, end: 70 });
  expect(cite).not.toHaveBeenCalled();
  send({ kind: "selection", requestId: 2, start: 1, end: 7 });
  expect(cite).toHaveBeenCalledExactlyOnceWith(1, 7);
  select(copyItem!.key);
  expect(copy).toHaveBeenCalledExactlyOnceWith("ne Two");
});

it("requires the current document and highlight ID before reporting window coordinates", () => {
  const render = mount();
  const onLocated = vi.fn();
  render({ highlight: { id: 8, start: 1, end: 7 }, onLocated });
  const native = webview.props!;
  send({ kind: "height", height: 100 });
  expect(webview.injectJavaScript).toHaveBeenLastCalledWith(
    "window.__t3MobileTableHighlight?.(8,1,7);true;",
  );
  send({ kind: "highlight", requestId: 7, top: 21, bottom: 40 });
  send({ kind: "highlight", requestId: 8, top: 21, bottom: 40 });
  send({ kind: "highlight", requestId: 8, top: 21, bottom: 40 });
  expect(onLocated).toHaveBeenCalledExactlyOnceWith(8, 121, 140);

  render({ markdown: props.markdown + "\n", highlight: { id: 8, start: 1, end: 7 }, onLocated });
  const updated = webview.props!;
  expect(tokenFrom(updated)).not.toBe(tokenFrom(native));
  send({ kind: "height", height: 100 });
  send({ kind: "highlight", requestId: 8, top: 41, bottom: 60 }, updated, tokenFrom(native));
  expect(onLocated).toHaveBeenCalledTimes(1);
});

it("never loads navigated content and only forwards links that belong to the table", () => {
  const render = mount();
  const onLinkPress = vi.fn();
  render({ links: ["https://example.test/"], onLinkPress });
  const navigate = webview.props!.onShouldStartLoadWithRequest!;
  expect(navigate({ url: "about:blank" } as Parameters<typeof navigate>[0])).toBe(true);
  for (const url of ["https://example.test/", "file:///anything", "data:text/html,hi"]) {
    expect(navigate({ url } as Parameters<typeof navigate>[0])).toBe(false);
  }
  send({ kind: "link", linkId: 1 });
  send({ kind: "link", linkId: 0 });
  expect(onLinkPress).toHaveBeenCalledExactlyOnceWith("https://example.test/");
});

it("takes the selection through the real reply scope and jumps back to that range", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const root = createRoot(document.createElement("div"));
  onTestFinished(() => {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  });
  const reply = "Intro\n\n| Choice | Value |\n| --- | --- |\n| A | same |\n| B | same |";
  const source = {
    environmentId: EnvironmentId.make("environment"),
    threadId: ThreadId.make("thread"),
    messageId: MessageId.make("reply"),
  };
  const onCite = vi.fn<(citation: AssistantCitation) => void>();
  const onLocated = vi.fn();
  nativeHighlight.mockClear();
  const render = (citation?: AssistantCitation) =>
    act(() =>
      root.render(
        <AssistantCitationPassage
          rowId="row"
          target={citation ? { requestId: 7, rowId: "row", citation, topInset: 20 } : null}
          measureViewportTop={(report) => report(10)}
          onLocated={onLocated}
        >
          <MobileCitationTableScope markdown={reply} source={source} onCite={onCite}>
            <AssistantMarkdownTableSegment
              path="0:0"
              markdown={reply}
              textStyle={style}
              onCiteText={vi.fn()}
            />
          </MobileCitationTableScope>
        </AssistantCitationPassage>,
      ),
    );
  render();
  send({ kind: "height", height: 100 });
  const native = webview.props!;
  act(() =>
    native.onCustomMenuSelection?.({
      nativeEvent: { key: native.menuItems![0]!.key, selectedText: "same" },
    } as MenuAction),
  );
  const tableText = "Choice\nValue\nA\nsame\nB\nsame";
  const start = tableText.lastIndexOf("same");
  const end = start + 4;
  send({ kind: "selection", requestId: 1, start, end });
  const citation = onCite.mock.calls[0]?.[0];
  expect(citation).toEqual({
    ...source,
    version: 1,
    text: "same",
    start: start + 6,
    end: end + 6,
    prefix: "Intro Choice Value A same B ",
    suffix: "",
  });
  expect(expandAssistantCitationsForProvider(serializeAssistantCitation(citation!))).toContain(
    '"text": "same"',
  );
  render(citation);
  expect(webview.injectJavaScript).toHaveBeenLastCalledWith(
    `window.__t3MobileTableHighlight?.(7,${start},${end});true;`,
  );
  send({ kind: "highlight", requestId: 7, top: 18, bottom: 32 });
  expect(onLocated).toHaveBeenCalledExactlyOnceWith({ requestId: 7, found: true, delta: 88 });
  expect(nativeHighlight).not.toHaveBeenCalled();
  render({ ...citation!, text: "Intro", start: 0, end: 5, prefix: "", suffix: " Choice Value" });
  if (process.env.T3_MOBILE_TEST_PLATFORM === "android") {
    expect(nativeHighlight).toHaveBeenCalledWith(expect.stringContaining('"text":"Intro"'));
  } else {
    expect(nativeHighlight).not.toHaveBeenCalled();
  }
});

it("drops a queued Cite callback from an old reply even when the new table has the same text", () => {
  const render = mount();
  const cite = vi.fn();
  render({ sourceIdentity: "first", onCiteRange: cite });
  send({ kind: "height", height: 100 });
  const old = webview.props!;
  act(() =>
    old.onCustomMenuSelection?.({
      nativeEvent: { key: old.menuItems![0]!.key, selectedText: "One" },
    } as MenuAction),
  );
  expect(webview.injectJavaScript).toHaveBeenLastCalledWith(
    'window.__t3MobileTableCapture?.(1,"One");true;',
  );
  render({ sourceIdentity: "second", onCiteRange: cite });
  send({ kind: "selection", requestId: 1, start: 0, end: 3 }, old);
  expect(cite).not.toHaveBeenCalled();
});

it("reports an unavailable exact highlight rather than reporting a different passage", () => {
  const render = mount();
  const onLocated = vi.fn();
  const unavailable = vi.fn();
  render({
    highlight: { id: 8, start: 1, end: 7 },
    onLocated,
    onHighlightUnavailable: unavailable,
  });
  send({ kind: "height", height: 100 });
  send({ kind: "highlight-missing", requestId: 7 });
  send({ kind: "highlight-missing", requestId: 8 });
  send({ kind: "highlight-missing", requestId: 8 });
  send({ kind: "highlight", requestId: 8, top: 21, bottom: 40 });
  expect(unavailable).toHaveBeenCalledExactlyOnceWith(8);
  expect(onLocated).not.toHaveBeenCalled();
});
