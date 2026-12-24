import {
  ASSISTANT_CITATION_MAX_TEXT_LENGTH,
  type AssistantCitation,
} from "@t3tools/contracts/assistantCitations";
import type { MessageId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { msg } from "gt-i18n";
import { Platform } from "nitro-ui-core";
import { useMemo } from "react";

import { m } from "../../i18n/messages.ts";
import { alert } from "../../ui/uikit.ts";
import type { TableCiteHandler } from "../markdown/Markdown.tsx";
import { citationSelectorForTableCell } from "./forkCitationText.ts";

export function useForkTableCite(
  { environmentId, threadId }: ScopedThreadRef,
  messageId: MessageId,
  markdown: string,
  onCite: ((citation: AssistantCitation) => void) | undefined,
): TableCiteHandler | undefined {
  return useMemo<TableCiteHandler | undefined>(() => {
    if (Platform.OS !== "android" || onCite === undefined) return;
    return (selection) => {
      if (
        selection !== null &&
        selection.end - selection.start > ASSISTANT_CITATION_MAX_TEXT_LENGTH
      ) {
        const max = ASSISTANT_CITATION_MAX_TEXT_LENGTH.toLocaleString();
        alert(m(msg("Quote is too long")), m(msg`Select up to ${{ max }} characters to cite.`));
        return;
      }
      const selector =
        selection === null ? null : citationSelectorForTableCell(markdown, selection);
      if (selector === null) {
        alert(
          m(msg("Unable to locate quote")),
          m(msg("Select more surrounding text to cite its source accurately.")),
        );
        return;
      }
      onCite({ version: 1, environmentId, threadId, messageId, ...selector });
    };
  }, [environmentId, threadId, messageId, markdown, onCite]);
}
