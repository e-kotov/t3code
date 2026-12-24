import { RegistryContext, useAtomValue } from "@effect/atom-react";
import {
  ASSISTANT_CITATION_MAX_COMMENT_LENGTH,
  ASSISTANT_CITATION_MAX_TEXT_LENGTH,
  type AssistantCitation,
} from "@t3tools/contracts/assistantCitations";
import type { EnvironmentId, MessageId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { withAssistantCitationComment } from "@t3tools/shared/assistantCitations";
import { T3UIKit } from "app-t3uikit";
import * as Atom from "effect/reactivity/Atom";
import { msg } from "gt-i18n";
import { useMemo, useState } from "react";
import { renderRoot, Text, TextInput, View, ViewController } from "nitro-ui-renderer";

import { m as mNow, useMessages } from "../../i18n/messages.ts";
import { appAtomRegistry } from "../../state/registry.ts";
import { Button } from "../../ui/Button.tsx";
import { GroupedSection } from "../../ui/Grouped.tsx";
import { Icon } from "../../ui/Icon.tsx";
import { Pressable } from "../../ui/Pressable.tsx";
import { ScrollPage } from "../../ui/ScrollPage.tsx";
import { useTheme } from "../../ui/theme.ts";
import { alert } from "../../ui/uikit.ts";
import {
  buildCitationTextModel,
  type CitationPassage,
  citationTextSelector,
} from "./forkCitationText.ts";

interface QuoteRequest {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
  readonly messageId: MessageId;
  readonly markdown: string;
  readonly onCite: (citation: AssistantCitation) => void;
}

const requestAtom = Atom.make<(QuoteRequest & { readonly session: number }) | null>(null).pipe(
  Atom.keepAlive,
);
let sheet: ViewController | undefined;
let native: T3UIKit | undefined;
let sessions = 0;
const uikit = () => (native ??= new T3UIKit());

function dismiss(session: number) {
  if (appAtomRegistry.get(requestAtom)?.session !== session) return;
  appAtomRegistry.set(requestAtom, null);
  uikit().dismissSheet();
}

/**
 * Quotes an assistant message: pick a paragraph or a table cell, optionally select the exact words
 * inside it, and cite them against the rendered text the other clients quote from.
 */
export function openQuoteAssistantMessageSheet(input: QuoteRequest): void {
  const session = ++sessions;
  appAtomRegistry.set(requestAtom, { ...input, session });
  if (sheet === undefined) {
    sheet = new ViewController();
    renderRoot(
      <RegistryContext.Provider value={appAtomRegistry}>
        <QuotePickerHost />
      </RegistryContext.Provider>,
      sheet,
    );
  }
  uikit().presentSheet(
    sheet,
    mNow(msg("Quote message")),
    "",
    () => {},
    () => {
      if (appAtomRegistry.get(requestAtom)?.session === session) {
        appAtomRegistry.set(requestAtom, null);
      }
    },
  );
}

function QuotePickerHost() {
  const request = useAtomValue(requestAtom);
  if (request === null) return null;
  return (
    <QuotePicker
      key={request.session}
      request={request}
      onCite={(citation) => {
        dismiss(request.session);
        request.onCite(citation);
      }}
    />
  );
}

function passageCaption(passage: CitationPassage, m: ReturnType<typeof useMessages>) {
  if (passage.table === undefined) return null;
  return passage.table.row === 0
    ? m(msg`Table ${{ table: passage.table.index + 1 }} · header`)
    : m(msg`Table ${{ table: passage.table.index + 1 }} · row ${{ row: passage.table.row }}`);
}

function QuotePicker(props: {
  readonly request: QuoteRequest;
  readonly onCite: (citation: AssistantCitation) => void;
}) {
  const theme = useTheme();
  const m = useMessages();
  const { request } = props;
  const model = useMemo(() => buildCitationTextModel(request.markdown), [request.markdown]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [range, setRange] = useState<{ readonly start: number; readonly end: number } | null>(null);
  const [comment, setComment] = useState("");
  const [wholeTable, setWholeTable] = useState(false);
  const passage = model.passages[selectedIndex] ?? null;
  const tableIndex = passage?.table?.index;
  const chosen = useMemo(() => {
    if (!wholeTable || tableIndex === undefined) return passage;
    const table = model.passages.filter((cell) => cell.table?.index === tableIndex);
    const first = table[0];
    const last = table.at(-1);
    if (first === undefined || last === undefined) return passage;
    return { start: first.start, end: last.end, text: model.text.slice(first.start, last.end) };
  }, [model, passage, tableIndex, wholeTable]);

  const confirmQuote = () => {
    if (chosen === null) return;
    const start = chosen.start + (range?.start ?? 0);
    const end = range === null ? chosen.end : chosen.start + range.end;
    if (end - start > ASSISTANT_CITATION_MAX_TEXT_LENGTH) {
      const max = ASSISTANT_CITATION_MAX_TEXT_LENGTH.toLocaleString();
      alert(mNow(msg("Quote is too long")), mNow(msg`Select up to ${{ max }} characters to cite.`));
      return;
    }
    const selector = citationTextSelector(model, start, end);
    if (selector === null) {
      alert(
        mNow(msg("Unable to locate quote")),
        mNow(msg("Select more surrounding text to cite its source accurately.")),
      );
      return;
    }
    const base: AssistantCitation = {
      version: 1,
      environmentId: request.environmentId,
      threadId: request.threadId,
      messageId: request.messageId,
      ...selector,
    };
    const trimmedComment = comment.trim();
    props.onCite(trimmedComment ? withAssistantCitationComment(base, trimmedComment) : base);
  };

  return (
    <ScrollPage
      gap={16}
      paddingTop={16}
      paddingBottom={24}
      paddingHorizontal={20}
      background={theme.sheet}
    >
      <Text fontSize={14} color={theme.secondary}>
        {m(msg("Choose a passage or table cell to quote in your reply."))}
      </Text>
      {model.passages.length === 0 ? (
        <Text fontSize={14} color={theme.muted}>
          {m(msg("No quotable text in this message."))}
        </Text>
      ) : (
        <GroupedSection>
          {model.passages.map((passage, index) => {
            const selected = index === selectedIndex;
            const caption = passageCaption(passage, m);
            return (
              <Pressable
                key={`${passage.start}:${passage.end}`}
                onPress={() => {
                  setSelectedIndex(index);
                  setWholeTable(false);
                  setRange(null);
                }}
                layout={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  paddingLeft: 16,
                  paddingRight: 16,
                  paddingTop: 12,
                  paddingBottom: 12,
                }}
              >
                <View layout={{ flex: 1, gap: 2 }}>
                  {caption === null ? null : (
                    <Text fontSize={12} color={theme.muted}>
                      {caption}
                    </Text>
                  )}
                  <Text
                    fontSize={14}
                    lineHeight={20}
                    color={selected ? theme.foreground : theme.secondary}
                    numberOfLines={4}
                  >
                    {passage.text}
                  </Text>
                </View>
                {selected ? <Icon name="checkmark" size={16} color={theme.primary} /> : null}
              </Pressable>
            );
          })}
        </GroupedSection>
      )}
      {chosen === null ? null : (
        <GroupedSection
          title={m(msg("Exact words"))}
          footer={m(msg("Select words to quote only part of the passage."))}
        >
          <View layout={{ padding: 12, gap: 8 }}>
            {tableIndex === undefined ? null : (
              <Button
                label={
                  wholeTable ? m(msg("Use selected cell")) : m(msg("Select across table cells"))
                }
                onPress={() => {
                  setWholeTable((value) => !value);
                  setRange(null);
                }}
              />
            )}
            <TextInput
              key={`${chosen.start}:${chosen.end}`}
              multiline
              defaultValue={chosen.text}
              onBeforeTextChange={(edit) => edit.text}
              onSelectionChanged={(change) => {
                const selection = change.selectedTextRange;
                // Provisional keyboard text would shift the offsets off the passage.
                setRange(
                  change.text === chosen.text &&
                    selection !== undefined &&
                    selection.end > selection.start
                    ? { start: selection.start, end: selection.end }
                    : null,
                );
              }}
              layout={{ minHeight: 68, height: undefined }}
            />
          </View>
        </GroupedSection>
      )}
      <GroupedSection title={m(msg({ context: "noun" })`Comment`)}>
        <View layout={{ padding: 12 }}>
          <TextInput
            multiline
            defaultValue=""
            placeholder={m(msg("Add an optional comment…"))}
            onTextChanged={(change) =>
              setComment(change.text.slice(0, ASSISTANT_CITATION_MAX_COMMENT_LENGTH))
            }
            layout={{ minHeight: 68, height: undefined }}
          />
        </View>
      </GroupedSection>
      <Button
        label={range === null ? m(msg("Quote in reply")) : m(msg("Quote selection in reply"))}
        tone="primary"
        fullWidth
        disabled={chosen === null}
        onPress={confirmQuote}
      />
    </ScrollPage>
  );
}
