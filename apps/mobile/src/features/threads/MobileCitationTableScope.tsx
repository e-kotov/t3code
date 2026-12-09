import { ASSISTANT_CITATION_MAX_TEXT_LENGTH, type AssistantCitation } from "@t3tools/contracts";
import { useGT } from "gt-react-native";
import {
  createContext,
  Fragment,
  useContext,
  useLayoutEffect,
  useMemo,
  type ReactNode,
} from "react";
import * as Dialog from "../../components/ui/Dialog";
import { withReferenceDefinitions, markdownReferenceDefinitions } from "../../lib/markdownDocument";
import {
  buildMobileTableCitationModel,
  locateMobileTableCitation,
  mobileTableCitationSelector,
  type MobileTableCitation,
} from "../../lib/mobileTableCitation";
import { SelectableMarkdownText } from "../../native/SelectableMarkdownText";
import type { SelectableMarkdownTextProps } from "../../native/SelectableMarkdownText.types";
import { ReadAloudMarkdownText } from "../read-aloud/ReadAloudMarkdownText";
import { MobileTablePassageTarget } from "./AssistantCitationPassage";
import { MobileCitationTable } from "./MobileCitationTable";

type Model = ReturnType<typeof buildMobileTableCitationModel>;
type Location = ReturnType<typeof locateMobileTableCitation>;
const TableScope = createContext<{
  readonly sourceIdentity: string | undefined;
  readonly model: Model;
  readonly cite: (table: MobileTableCitation, start: number, end: number) => void;
  readonly location: Location;
  readonly requestId: number | null;
  readonly onLocated: (id: number, windowTop: number) => void;
  readonly onUnavailable: (id: number) => void;
} | null>(null);

export function MobileCitationTableScope(props: {
  readonly markdown: string;
  readonly source?: Pick<AssistantCitation, "environmentId" | "threadId" | "messageId"> | undefined;
  readonly onCite?: ((citation: AssistantCitation) => void) | undefined;
  readonly children: ReactNode;
}) {
  const gt = useGT();
  const passage = useContext(MobileTablePassageTarget);
  const request = passage?.target;
  const needsTable = !!(props.source && (props.onCite || request));
  const model = useMemo(
    () => (needsTable ? buildMobileTableCitationModel(props.markdown) : null),
    [needsTable, props.markdown],
  );
  const source = props.source;
  const onCite = props.onCite;
  const citation = request?.citation;
  const location =
    source &&
    citation &&
    source.messageId === citation.messageId &&
    source.environmentId === citation.environmentId &&
    source.threadId === citation.threadId
      ? locateMobileTableCitation(model, citation)
      : null;
  const requestId = location && request ? request.requestId : null;
  const claim = passage?.claim;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Claim the imperative viewport navigation while the table renderer owns this exact passage.
  useLayoutEffect(() => {
    if (requestId !== null) return claim?.(requestId);
  }, [claim, requestId]);

  return (
    <TableScope
      value={{
        sourceIdentity: source
          ? JSON.stringify([source.environmentId, source.threadId, source.messageId])
          : undefined,
        model,
        location,
        requestId,
        onLocated: (id, top) => passage?.locate(id, top),
        onUnavailable: (id) => {
          if (!passage?.unavailable(id)) return;
          Dialog.alert(
            gt`Could not highlight the table passage`,
            gt`You are at the source response. Your saved quote is unchanged.`,
          );
        },
        cite: (table, start, end) => {
          if (!model || !source || !onCite) return;
          const selector = mobileTableCitationSelector(model, table, start, end);
          if (!selector) return;
          if (selector.text.length > ASSISTANT_CITATION_MAX_TEXT_LENGTH) {
            Dialog.alert(
              gt`Quote is too long`,
              gt`Select up to ${{ max: ASSISTANT_CITATION_MAX_TEXT_LENGTH.toLocaleString() }} characters to cite.`,
            );
            return;
          }
          onCite({ ...source, version: 1, ...selector });
        },
      }}
    >
      {props.children}
    </TableScope>
  );
}

export function useTableCitationFold(path: string) {
  const table = useContext(TableScope);
  return table?.location?.table.path.startsWith(path) ? table.requestId : null;
}

type ReadAloudProps = Parameters<typeof ReadAloudMarkdownText>[0]["readAloud"];

export function AssistantMarkdownTableSegment({
  path,
  readAloud,
  ...markdownProps
}: SelectableMarkdownTextProps & {
  readonly path: string;
  readonly readAloud?: ReadAloudProps | undefined;
}) {
  const scope = useContext(TableScope);
  const markdown = markdownProps.markdown;
  const renderMarkdown = (text: string) => {
    const props = { ...markdownProps, markdown: text };
    return readAloud ? (
      <ReadAloudMarkdownText {...props} readAloud={readAloud} />
    ) : (
      <SelectableMarkdownText {...props} />
    );
  };
  if (!scope?.model) return renderMarkdown(markdown);
  // Renderer and selector must agree on exact source offsets before substituting a table.
  const source = markdown.startsWith("\uFEFF") ? markdown.slice(1) : markdown;
  const tables = scope.model.tables.filter(
    (entry) => entry.path === path && source.slice(entry.offset, entry.endOffset) === entry.source,
  );
  if (tables.length === 0) return renderMarkdown(markdown);
  const definitions = markdownReferenceDefinitions(source);
  const parts: ReactNode[] = [];
  let cursor = 0;
  const plain = (end: number) => {
    const text = source.slice(cursor, end);
    if (text.trim()) {
      parts.push(
        <Fragment key={`text:${cursor}`}>
          {renderMarkdown(withReferenceDefinitions(text, definitions))}
        </Fragment>,
      );
    }
    cursor = end;
  };
  for (const table of tables) {
    plain(table.offset);
    const location = scope.location?.table === table ? scope.location : null;
    const highlight =
      location && scope.requestId !== null
        ? { id: scope.requestId, start: location.start, end: location.end }
        : null;
    parts.push(
      <MobileCitationTable
        key={`table:${table.offset}`}
        sourceIdentity={scope.sourceIdentity}
        rows={table.rows}
        text={table.text}
        markdown={table.source}
        textStyle={markdownProps.textStyle}
        links={table.links}
        onCiteRange={
          markdownProps.onCiteText ? (start, end) => scope.cite(table, start, end) : undefined
        }
        highlight={highlight}
        onLocated={scope.onLocated}
        onHighlightUnavailable={scope.onUnavailable}
        onLinkPress={markdownProps.onLinkPress}
        fallback={renderMarkdown(withReferenceDefinitions(table.source, definitions))}
      />,
    );
    cursor = table.endOffset;
  }
  plain(source.length);
  return parts;
}
