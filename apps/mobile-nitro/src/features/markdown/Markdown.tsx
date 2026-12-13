import type { AssistantTextSelector } from "@t3tools/shared/assistantCitations";
import { flattenThemeColor, themeColorWithAlpha } from "@t3tools/shared/mobileTheme";
import { T3MarkdownView, type MarkdownTableSelection } from "app-t3markdown";
import { msg } from "gt-i18n";
import { Platform } from "nitro-ui-core";
import { memo, type ReactNode, useCallback, useContext } from "react";
import {
  registerView,
  RootLayoutContext,
  type SharedViewProps,
  View,
  viewPropsSetters,
} from "nitro-ui-renderer";

import { type MessageResolver, useMessages } from "../../i18n/messages.ts";
import { appAtomRegistry } from "../../state/registry.ts";
import { appearanceTypographyAtom, useAppearanceTypography } from "../../ui/fonts.ts";
import { type Theme, useTheme } from "../../ui/theme.ts";
import { citationSelectorsByPart, tableSelectionInMessage } from "../thread/forkCitationText.ts";
import {
  joinLinksJson,
  type MarkdownImage,
  markdownLinksJson,
  markdownParts,
  markdownWithHtmlImages,
  markdownWithMultilineFileLinks,
} from "./markdownDocument.ts";
import { fileLinkColor, markdownStyleJson, type MarkdownStyleVariant } from "./markdownStyle.ts";

interface NativeMarkdownProps extends SharedViewProps {
  markdown?: string;
  styleJson?: string;
  linksJson?: string;
  linkMenusJson?: string;
  hugsContent?: boolean;
  preserveSoftBreaks?: boolean;
  literalMath?: boolean;
  blockSlotsJson?: string;
  streaming?: boolean;
}

declare module "nitro-ui-renderer" {
  interface ViewDefinitionMap {
    T3MarkdownView: { view: T3MarkdownView; props: NativeMarkdownProps };
  }
}

const NativeMarkdown = registerView("T3MarkdownView", () => new T3MarkdownView(), {
  ...viewPropsSetters,
  styleJson: (view, styleJson) => {
    view.styleJson = styleJson ?? "";
  },
  linksJson: (view, linksJson) => {
    view.linksJson = linksJson ?? "";
  },
  linkMenusJson: (view, linkMenusJson) => {
    view.linkMenusJson = linkMenusJson ?? "";
  },
  hugsContent: (view, hugsContent) => {
    view.hugsContent = hugsContent ?? false;
  },
  literalMath: (view, literalMath) => {
    view.literalMath = literalMath ?? false;
  },
  preserveSoftBreaks: (view, preserveSoftBreaks) => {
    view.preserveSoftBreaks = preserveSoftBreaks ?? false;
  },
  blockSlotsJson: (view, blockSlotsJson) => {
    view.blockSlotsJson = blockSlotsJson ?? "";
  },
  markdown: (view, markdown) => {
    view.markdown = markdown ?? "";
  },
  streaming: (view, streaming) => {
    view.streaming = streaming ?? false;
  },
});

let prewarmHost: T3MarkdownView | null = null;

/** Pre-parses and pre-lays out non-streaming markdown off the scroll critical path. */
export function prewarmMarkdown(
  text: string,
  theme: Theme,
  m: MessageResolver,
  options?: { readonly splitImages?: boolean; readonly width?: number },
): void {
  if (text.trim().length === 0) return;
  prewarmHost ??= new T3MarkdownView();
  const typography = appAtomRegistry.get(appearanceTypographyAtom);
  const styleJson = markdownStyleJson(theme, m, typography);
  const fileColor = fileLinkColor(theme);
  const width = options?.width ?? 0;
  if (options?.splitImages) {
    const parts = markdownParts(text);
    for (const part of parts) {
      if (part.kind !== "markdown" || part.text.trim().length === 0) continue;
      const prepared = markdownWithMultilineFileLinks(markdownWithHtmlImages(part.text));
      prewarmHost.prewarm(prepared, styleJson, markdownLinksJson(prepared, fileColor), width);
    }
    return;
  }
  const prepared = markdownWithMultilineFileLinks(markdownWithHtmlImages(text));
  prewarmHost.prewarm(prepared, styleJson, markdownLinksJson(prepared, fileColor), width);
}

export type { MarkdownImage };
export type TableCiteHandler = (selection: MarkdownTableSelection | null) => void;

export interface MarkdownProps {
  readonly citation?: AssistantTextSelector | undefined;
  readonly onTableCite?: TableCiteHandler | undefined;
  readonly text: string;
  readonly streaming?: boolean;
  /** A link tapped, or opened from the default menu; without it, web links open in Safari. */
  readonly onLinkPress?: (url: string) => void;
  /**
   * Long-press menus of the links that have their own, as the native view's `linkMenusJson`. Any
   * other link gets Open, Copy and (on iOS) Share.
   */
  readonly linkMenusJson?: string;
  /** An item of a link's own menu chosen, by its id. */
  readonly onLinkMenuAction?: (url: string, id: string) => void;
  /** More `linksJson` entries for this document (thread and mention chips), ahead of its file links. */
  readonly linksJson?: string;
  /** Where the text is drawn, when not on the thread's canvas. */
  readonly variant?: MarkdownStyleVariant;
  /** An image drawn inside the native renderer tapped; falls back to `onLinkPress`. */
  readonly onImagePress?: (url: string) => void;
  /** Called when a GFM task-list checkbox is toggled. */
  readonly onTaskListItemPress?: (index: number, checked: boolean, text: string) => void;
  /** Active native block slots (`{ [slotId]: heightPt }`) and layout callback. */
  readonly blockSlotsJson?: string;
  readonly onBlockSlotsLayout?: (layoutJson: string) => void;
  /** Draws images alone on a line, as apps/mobile's image renderer does; else the renderer does. */
  readonly renderImage?: (image: MarkdownImage, index: number) => ReactNode;
}

const PARTS_LAYOUT = { gap: 8, alignItems: "stretch" } as const;
const IMAGE_PART_LAYOUT = { alignItems: "flex-start" } as const;

/** Markdown drawn by the enriched-markdown renderer, the one the React Native app uses. */
export const Markdown = memo(function Markdown(props: MarkdownProps) {
  const parts = props.renderImage ? markdownParts(props.text) : null;
  if (parts === null || parts.length === 1) {
    const only = parts?.[0];
    return only?.kind === "image" ? (
      props.renderImage!(only.image, 0)
    ) : (
      <MarkdownText
        text={props.text}
        citation={
          props.citation === undefined
            ? undefined
            : (citationSelectorsByPart([props.text], props.citation)[0] ?? undefined)
        }
        onTableCite={props.onTableCite}
        streaming={props.streaming}
        onLinkPress={props.onLinkPress}
        linkMenusJson={props.linkMenusJson}
        onLinkMenuAction={props.onLinkMenuAction}
        linksJson={props.linksJson}
        variant={props.variant}
        onImagePress={props.onImagePress}
        onTaskListItemPress={props.onTaskListItemPress}
        blockSlotsJson={props.blockSlotsJson}
        onBlockSlotsLayout={props.onBlockSlotsLayout}
      />
    );
  }
  const citations =
    props.citation === undefined
      ? null
      : citationSelectorsByPart(
          parts.map((part) => (part.kind === "markdown" ? part.text : null)),
          props.citation,
        );
  let imageIndex = 0;
  return (
    <View layout={PARTS_LAYOUT}>
      {parts.map((part, index) =>
        part.kind === "image" ? (
          <View key={`img:${part.line}:${part.slot ?? 0}`} layout={IMAGE_PART_LAYOUT}>
            {props.renderImage!(part.image, imageIndex++)}
          </View>
        ) : (
          <MarkdownText
            key={`md:${part.line}`}
            text={part.text}
            citation={citations?.[index] ?? undefined}
            onTableCite={props.onTableCite}
            tableSource={props.text}
            tablePartLine={part.line}
            streaming={props.streaming === true && index === parts.length - 1}
            onLinkPress={props.onLinkPress}
            linkMenusJson={props.linkMenusJson}
            onLinkMenuAction={props.onLinkMenuAction}
            linksJson={props.linksJson}
            variant={props.variant}
            onImagePress={props.onImagePress}
            onTaskListItemPress={props.onTaskListItemPress}
            blockSlotsJson={props.blockSlotsJson}
            onBlockSlotsLayout={props.onBlockSlotsLayout}
          />
        ),
      )}
    </View>
  );
});

const MarkdownText = memo(function MarkdownText(props: {
  readonly citation?: AssistantTextSelector | undefined;
  readonly onTableCite?: TableCiteHandler | undefined;
  readonly tableSource?: string | undefined;
  readonly tablePartLine?: number | undefined;
  readonly text: string;
  readonly streaming?: boolean | undefined;
  readonly onLinkPress?: ((url: string) => void) | undefined;
  readonly linkMenusJson?: string | undefined;
  readonly onLinkMenuAction?: ((url: string, id: string) => void) | undefined;
  readonly linksJson?: string | undefined;
  readonly variant?: MarkdownStyleVariant | undefined;
  readonly onImagePress?: ((url: string) => void) | undefined;
  readonly onTaskListItemPress?:
    | ((index: number, checked: boolean, text: string) => void)
    | undefined;
  readonly blockSlotsJson?: string | undefined;
  readonly onBlockSlotsLayout?: ((layoutJson: string) => void) | undefined;
}) {
  const theme = useTheme();
  const typography = useAppearanceTypography();
  const requestLayout = useContext(RootLayoutContext);
  const m = useMessages();
  const baseStyleJson = markdownStyleJson(theme, m, typography, props.variant);
  const styleJson =
    props.citation === undefined || Platform.OS !== "android"
      ? baseStyleJson
      : JSON.stringify({
          ...JSON.parse(baseStyleJson),
          citation: {
            text: props.citation.text,
            prefix: props.citation.prefix,
            suffix: props.citation.suffix,
            color: flattenThemeColor(themeColorWithAlpha(theme.primary, 0.45), theme.screen),
          },
        });
  const preparedText = markdownWithMultilineFileLinks(markdownWithHtmlImages(props.text));
  const linksJson = joinLinksJson(
    props.linksJson ?? "",
    markdownLinksJson(preparedText, fileLinkColor(theme)),
  );
  const { onLinkPress, onLinkMenuAction, onImagePress, onTaskListItemPress, onBlockSlotsLayout } =
    props;
  const onTableCite = Platform.OS === "android" && !props.streaming ? props.onTableCite : undefined;
  const tableSource = onTableCite === undefined ? undefined : props.tableSource;
  const tablePartLine = tableSource === undefined ? 0 : (props.tablePartLine ?? 0);
  const tablePart = tableSource === undefined ? "" : props.text;
  const citeLabel =
    onTableCite === undefined ? "" : m(msg({ context: "verb, quote selected text" })`Cite`);
  const imagePress = onImagePress ?? onLinkPress;
  const bind = useCallback(
    (view: T3MarkdownView | null) => {
      if (view === null) return;
      // An image loading changes the height outside a commit, so the view asks for a layout pass.
      if (requestLayout !== undefined) view.setOnLayoutInvalidated(requestLayout);
      if (onLinkPress !== undefined) {
        view.setOnLinkPress(onLinkPress);
      }
      if (onLinkMenuAction !== undefined) {
        view.setOnLinkMenuAction(onLinkMenuAction);
      }
      if (onTableCite !== undefined) {
        view.setOnTableCite(citeLabel, (selection) =>
          onTableCite(
            tableSource === undefined
              ? selection
              : tableSelectionInMessage(tableSource, tablePart, tablePartLine, selection),
          ),
        );
      }
      if (imagePress !== undefined) {
        view.setOnImagePress(imagePress);
      }
      if (onTaskListItemPress !== undefined) {
        view.setOnTaskListItemPress(onTaskListItemPress);
      }
      if (onBlockSlotsLayout !== undefined) {
        view.setOnBlockSlotsLayout(onBlockSlotsLayout);
      }
      return () => {
        view.setOnLayoutInvalidated(undefined);
        view.setOnLinkPress(undefined);
        view.setOnLinkMenuAction(undefined);
        if (onTableCite !== undefined) view.setOnTableCite("", undefined);
        view.setOnImagePress(undefined);
        view.setOnTaskListItemPress(undefined);
        view.setOnBlockSlotsLayout(undefined);
      };
    },
    [
      requestLayout,
      onLinkPress,
      onLinkMenuAction,
      onTableCite,
      citeLabel,
      tableSource,
      tablePartLine,
      tablePart,
      imagePress,
      onTaskListItemPress,
      onBlockSlotsLayout,
    ],
  );
  return (
    <NativeMarkdown
      styleJson={styleJson}
      linksJson={linksJson}
      linkMenusJson={props.linkMenusJson ?? ""}
      hugsContent={props.variant === "userBubble"}
      // apps/mobile's `preserveSoftBreaks`: a line break the user typed stays a line break.
      preserveSoftBreaks={props.variant === "userBubble"}
      literalMath={props.variant === "userBubble"}
      blockSlotsJson={props.blockSlotsJson ?? ""}
      markdown={preparedText}
      streaming={props.streaming ?? false}
      ref={bind}
    />
  );
});
