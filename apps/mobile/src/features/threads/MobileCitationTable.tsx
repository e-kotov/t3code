import { useGT } from "gt-react-native";
import { ASSISTANT_CITATION_MAX_TEXT_LENGTH } from "@t3tools/contracts";
import {
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Pressable, View, useWindowDimensions, type ViewInstance } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";

import { AppText } from "../../components/ui/AppText";
import * as Dialog from "../../components/ui/Dialog";
import { copyTextWithHaptic } from "../../lib/copyTextWithHaptic";
import {
  buildMobileTableCitationDocument,
  mobileTableCitationHighlightScript,
  mobileTableCitationSelectionScript,
  readMobileTableCitationMessage,
  type MobileTableCitationCell,
} from "../../lib/mobileTableCitationDocument";
import { webViewDecelerationRate } from "../../lib/webViewDecelerationRate";
import type { NativeMarkdownTextStyle } from "../../native/SelectableMarkdownText.types";

export interface MobileCitationTableProps {
  readonly sourceIdentity?: string | undefined;
  readonly rows: readonly (readonly MobileTableCitationCell[])[];
  readonly text: string;
  readonly markdown: string;
  readonly textStyle: NativeMarkdownTextStyle;
  readonly links?: ReadonlyArray<string> | undefined;
  readonly onLinkPress?: ((href: string) => void) | undefined;
  readonly onCiteRange?: ((start: number, end: number) => void) | undefined;
  readonly highlight: { readonly id: number; readonly start: number; readonly end: number } | null;
  readonly onLocated?: ((id: number, windowTop: number, windowBottom: number) => void) | undefined;
  readonly onHighlightUnavailable?: ((id: number) => void) | undefined;
  readonly fallback?: ReactNode;
}

/** Give each document its own bridge and selection state. A streaming replacement must
 * never pair the old WebView's offsets with the new table's source. */
export function MobileCitationTable(props: MobileCitationTableProps) {
  const highlightColor = props.textStyle.selectionHandleColor ?? props.textStyle.linkColor;
  const { fontScale } = useWindowDimensions();
  const { color, dividerColor, codeBlockBackgroundColor, fontSize, lineHeight } = props.textStyle;
  const documentKey = useMemo(
    () =>
      JSON.stringify([
        props.sourceIdentity,
        props.markdown,
        props.text,
        props.rows,
        props.links,
        color,
        dividerColor,
        codeBlockBackgroundColor,
        fontSize,
        lineHeight,
        fontScale,
        highlightColor,
      ]),
    [
      props.sourceIdentity,
      props.markdown,
      props.text,
      props.rows,
      props.links,
      color,
      dividerColor,
      codeBlockBackgroundColor,
      fontSize,
      lineHeight,
      fontScale,
      highlightColor,
    ],
  );
  return (
    <TableSurface
      key={documentKey}
      {...props}
      fontScale={fontScale}
      highlightColor={highlightColor}
    />
  );
}

const CITE = "t3CiteSelectedTableText";
const COPY = "t3CopySelectedTableText";

function TableSurface(
  props: MobileCitationTableProps & { readonly highlightColor: string; readonly fontScale: number },
) {
  const gt = useGT();
  const view = useRef<WebView<object>>(null);
  const surface = useRef<ViewInstance>(null);
  const token = `table-${useId().replace(/[^a-z0-9_-]/gi, "_")}`;
  const [height, setHeight] = useState(0);
  const [failed, setFailed] = useState(false);
  const nextRequest = useRef(0);
  const pendingSelection = useRef<number | null>(null);
  const pendingHighlight = useRef<number | null>(null);
  const mounted = useRef(false);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Invalidate bridge replies from an unmounted WebView document.
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      pendingSelection.current = null;
      pendingHighlight.current = null;
    };
  }, []);
  const reportedFailure = useRef<number | null>(null);
  const unavailable = (id: number) => {
    if (reportedFailure.current === id) return;
    reportedFailure.current = id;
    props.onHighlightUnavailable?.(id);
  };
  const reportFailure = useEffectEvent(unavailable);
  const targetId = props.highlight?.id;
  const start = props.highlight?.start;
  const end = props.highlight?.end;
  const text = props.text;
  const isReady = height > 0 && !failed;
  // The keyed document keeps the same native source across ordinary React updates.
  const [source] = useState(() => ({
    baseUrl: "about:blank",
    html: buildMobileTableCitationDocument({
      rows: props.rows,
      token,
      fontSize: props.textStyle.fontSize * props.fontScale,
      lineHeight: props.textStyle.lineHeight * props.fontScale,
      colors: {
        text: props.textStyle.color,
        border: props.textStyle.dividerColor,
        header: props.textStyle.codeBlockBackgroundColor,
        highlight: props.highlightColor,
      },
    }),
  }));
  const copyLabel = gt({ context: "verb" })`Copy`;
  const citeLabel = gt({ context: "verb, quote selected text" })`Cite`;
  const tableLabel = gt({ context: "file view mode" })`Table`;
  const menuItems = useMemo(
    () => [
      ...(props.onCiteRange ? [{ key: CITE, label: citeLabel }] : []),
      { key: COPY, label: copyLabel },
    ],
    [citeLabel, copyLabel, props.onCiteRange],
  );

  // The target may be set before the WebView has laid out the table.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Synchronize the target with the mounted WebView document.
  useEffect(() => {
    const webview = view.current;
    pendingHighlight.current = null;
    if (targetId === undefined || start === undefined || end === undefined) return;
    if (failed) {
      reportFailure(targetId);
      return;
    }
    if (!isReady) return;
    pendingHighlight.current = targetId;
    webview?.injectJavaScript(mobileTableCitationHighlightScript(targetId, start, end));
    const timeout = setTimeout(() => {
      if (pendingHighlight.current !== targetId) return;
      pendingHighlight.current = null;
      reportFailure(targetId);
    }, 5000);
    return () => {
      clearTimeout(timeout);
      pendingHighlight.current = null;
      webview?.injectJavaScript(mobileTableCitationHighlightScript(targetId, 0, 0));
    };
  }, [isReady, failed, targetId, start, end]);

  // A local document must report its intrinsic height; otherwise the native fallback
  // is preferable to a blank table (e.g. after a WebView initialization failure).
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Native layout acknowledgement timeout.
  useEffect(() => {
    if (isReady || failed) return;
    const timeout = setTimeout(() => setFailed(true), 5000);
    return () => clearTimeout(timeout);
  }, [isReady, failed]);

  const onMessage = (event: WebViewMessageEvent) => {
    if (!mounted.current) return;
    const message = readMobileTableCitationMessage(event.nativeEvent.data, token, text.length);
    if (!message) return;
    switch (message.kind) {
      case "height":
        setHeight(message.height);
        return;
      case "link": {
        const href = props.links?.[message.linkId];
        if (href !== undefined) props.onLinkPress?.(href);
        return;
      }
      case "selection":
      case "selection-missing":
        if (pendingSelection.current !== message.requestId) return;
        pendingSelection.current = null;
        if (message.kind === "selection") props.onCiteRange?.(message.start, message.end);
        else {
          Dialog.alert(
            gt`Unable to locate quote`,
            gt`Select more surrounding text to cite its source accurately.`,
          );
        }
        return;
      case "highlight-missing":
        if (pendingHighlight.current === message.requestId) {
          pendingHighlight.current = null;
          unavailable(message.requestId);
        }
        return;
      case "highlight":
        if (pendingHighlight.current !== message.requestId) return;
        surface.current?.measureInWindow((_x, y) => {
          if (pendingHighlight.current !== message.requestId || !Number.isFinite(y)) return;
          pendingHighlight.current = null;
          props.onLocated?.(message.requestId, y + message.top, y + message.bottom);
        });
    }
  };

  const copyTable = () =>
    Dialog.alert(tableLabel, undefined, [
      { text: gt`Cancel`, style: "cancel" },
      { text: gt`Copy as Markdown`, onPress: () => copyTextWithHaptic(props.markdown) },
      {
        text: copyLabel,
        onPress: () =>
          copyTextWithHaptic(
            props.rows.map((row) => row.map((cell) => cell.text).join("\t")).join("\n"),
          ),
      },
    ]);
  const renderFailed = () => {
    pendingHighlight.current = null;
    pendingSelection.current = null;
    setFailed(true);
  };

  return (
    <View style={{ minWidth: 0 }}>
      {failed ? (
        (props.fallback ?? <AppText selectable>{text}</AppText>)
      ) : (
        <View ref={surface} collapsable={false} style={{ height: Math.max(44, height) }}>
          <WebView<object>
            ref={view}
            source={source}
            onMessage={onMessage}
            menuItems={menuItems}
            onCustomMenuSelection={({ nativeEvent }) => {
              if (!mounted.current) return;
              const { key, selectedText } = nativeEvent;
              if (!selectedText?.trim()) return;
              if (key === COPY) {
                pendingSelection.current = null;
                copyTextWithHaptic(selectedText);
                return;
              }
              if (key !== CITE || !props.onCiteRange || !isReady || !view.current) return;
              if (selectedText.length > ASSISTANT_CITATION_MAX_TEXT_LENGTH) {
                Dialog.alert(
                  gt`Quote is too long`,
                  gt`Select up to ${{ max: ASSISTANT_CITATION_MAX_TEXT_LENGTH.toLocaleString() }} characters to cite.`,
                );
                return;
              }
              const requestId = ++nextRequest.current;
              pendingSelection.current = requestId;
              view.current.injectJavaScript(
                mobileTableCitationSelectionScript(requestId, selectedText),
              );
            }}
            originWhitelist={["*"]}
            onShouldStartLoadWithRequest={(request) => request.url === "about:blank"}
            onError={renderFailed}
            onRenderProcessGone={renderFailed}
            onContentProcessDidTerminate={renderFailed}
            allowsLinkPreview={false}
            dataDetectorTypes="none"
            textZoom={100}
            domStorageEnabled={false}
            cacheEnabled={false}
            sharedCookiesEnabled={false}
            thirdPartyCookiesEnabled={false}
            allowFileAccess={false}
            allowFileAccessFromFileURLs={false}
            allowUniversalAccessFromFileURLs={false}
            setSupportMultipleWindows={false}
            javaScriptCanOpenWindowsAutomatically={false}
            mixedContentMode="never"
            nestedScrollEnabled={false}
            showsVerticalScrollIndicator={false}
            showsHorizontalScrollIndicator
            contentInsetAdjustmentBehavior="never"
            bounces={false}
            overScrollMode="never"
            decelerationRate={webViewDecelerationRate}
            style={{ flex: 1, backgroundColor: "transparent" }}
          />
        </View>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${copyLabel}: ${tableLabel}`}
        onPress={copyTable}
        className="self-end px-2 py-1"
      >
        <AppText className="text-xs text-muted-foreground">{copyLabel}</AppText>
      </Pressable>
    </View>
  );
}
