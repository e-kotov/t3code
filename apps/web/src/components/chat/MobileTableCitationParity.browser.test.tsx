import type { AssistantCitation } from "@t3tools/contracts/assistantCitations";
import { EnvironmentId, MessageId, ThreadId } from "@t3tools/contracts/baseSchemas";
import {
  serializeAssistantCitation,
  type AssistantTextSelector,
} from "@t3tools/shared/assistantCitations";
import { projectComposerContextForProvider } from "@t3tools/shared/composerContextReferences";
import { expect, it, vi } from "vite-plus/test";

import {
  captureAssistantTextSelection,
  resolveAssistantCitationRange,
} from "~/lib/assistantTextSelection";
import { render } from "../../../test/render";
import ChatMarkdown from "../ChatMarkdown";

// Keep the browser oracle in web without including mobile source in web's composite TS project.
interface MobileTable {
  readonly rows: readonly (readonly { readonly text: string; readonly start: number }[])[];
}
interface MobileModel {
  readonly tables: readonly MobileTable[];
}
interface MobileTableCitationApi {
  buildMobileTableCitationModel(markdown: string): MobileModel | null;
  mobileTableCitationSelector(
    model: MobileModel,
    table: MobileTable,
    start: number,
    end: number,
  ): AssistantTextSelector | null;
  locateMobileTableCitation(
    model: MobileModel,
    selector: AssistantTextSelector,
  ): { table: MobileTable; start: number; end: number } | null;
}
const loadMobileTableCitation = import.meta.glob<MobileTableCitationApi>(
  "../../../../mobile/src/lib/mobileTableCitation.ts",
);

const markdown = `Before the table.

| Location | Value |
| --- | --- |
| First | **same** 🚀 |
| Second | **same** 🚀 |
| Third | [終点](https://example.test/) |

After the table.`;

function citation(selector: AssistantTextSelector): AssistantCitation {
  return {
    version: 1,
    environmentId: EnvironmentId.make("environment"),
    threadId: ThreadId.make("thread"),
    messageId: MessageId.make("reply"),
    ...selector,
    comment: "Explain this passage.",
  };
}

function textIn(selector: string, root: HTMLElement): Text {
  const element = root.querySelector(selector);
  if (!element) throw new Error(`Missing element ${selector}`);
  const walker = root.ownerDocument.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.textContent?.trim()) return node as Text;
  }
  throw new Error(`Missing text in ${selector}`);
}

it.each([
  {
    name: "the second occurrence",
    from: { row: 2, col: 1, selector: "tbody tr:nth-child(2) td:nth-child(2) strong", offset: 0 },
    to: { row: 2, col: 1, selector: "tbody tr:nth-child(2) td:nth-child(2) strong", offset: 4 },
    quote: "same",
  },
  {
    name: "partial cells across rows",
    from: { row: 2, col: 0, selector: "tbody tr:nth-child(2) td:first-child", offset: 2 },
    to: { row: 3, col: 1, selector: "tbody tr:nth-child(3) td:nth-child(2) a", offset: 1 },
    quote: "cond\nsame 🚀\nThird\n終",
  },
])(
  "sends and jumps to $name identically in desktop and mobile citations",
  async ({ from, to, quote }) => {
    const {
      buildMobileTableCitationModel,
      mobileTableCitationSelector,
      locateMobileTableCitation,
    } = await loadMobileTableCitation["../../../../mobile/src/lib/mobileTableCitation.ts"]!();
    const model = buildMobileTableCitationModel(markdown);
    if (!model || model.tables.length !== 1) throw new Error("Missing mobile table model");
    const table = model.tables[0]!;
    const start = table.rows[from.row]![from.col]!.start + from.offset;
    const end = table.rows[to.row]![to.col]!.start + to.offset;

    await using screen = await render(
      <div data-assistant-citation-source="reply">
        <ChatMarkdown cwd={undefined} text={markdown} />
      </div>,
    );
    const source = screen.container.querySelector<HTMLElement>("[data-assistant-citation-source]");
    if (!source) throw new Error("Missing desktop citation source");
    await vi.waitFor(() => expect(source.querySelectorAll("tbody td")).toHaveLength(6));
    const firstText = textIn(from.selector, source);
    const lastText = textIn(to.selector, source);
    const range = document.createRange();
    range.setStart(firstText, from.offset);
    range.setEnd(lastText, to.offset);
    const selection = window.getSelection();
    if (!selection) throw new Error("Missing browser selection");
    selection.removeAllRanges();
    selection.addRange(range);
    try {
      const desktop = captureAssistantTextSelection(screen.container, selection)?.selector;
      const mobile = mobileTableCitationSelector(model, table, start, end);
      if (!desktop || !mobile) throw new Error("Missing citation selector");
      expect(desktop.text).toBe(quote);
      expect(mobile).toEqual(desktop);

      const mobileMarker = serializeAssistantCitation(citation(mobile));
      const desktopMarker = serializeAssistantCitation(citation(desktop));
      expect(mobileMarker).toBe(desktopMarker);
      const providerText = (marker: string) =>
        projectComposerContextForProvider({ text: `Review ${marker}`, records: [] });
      expect(providerText(mobileMarker)).toBe(providerText(desktopMarker));
      expect(providerText(mobileMarker)).toContain('"comment": "Explain this passage."');

      const onDesktop = resolveAssistantCitationRange(source, mobile);
      expect(onDesktop?.startContainer).toBe(firstText);
      expect(onDesktop?.startOffset).toBe(from.offset);
      expect(onDesktop?.endContainer).toBe(lastText);
      expect(onDesktop?.endOffset).toBe(to.offset);
      expect(locateMobileTableCitation(model, desktop)).toEqual({ table, start, end });
    } finally {
      selection.removeAllRanges();
    }
  },
);
