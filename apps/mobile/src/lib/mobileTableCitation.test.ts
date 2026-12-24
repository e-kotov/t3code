import { expect, it } from "vite-plus/test";
import { EnvironmentId, MessageId, ThreadId } from "@t3tools/contracts/baseSchemas";
import {
  createAssistantTextSelector,
  expandAssistantCitationsForProvider,
  serializeAssistantCitation,
} from "@t3tools/shared/assistantCitations";
import {
  buildMobileTableCitationModel,
  locateMobileTableCitation,
  mobileTableCitationSelector,
} from "./mobileTableCitation";

const id = {
  version: 1 as const,
  environmentId: EnvironmentId.make("environment"),
  threadId: ThreadId.make("thread"),
  messageId: MessageId.make("reply"),
};
const fixture = [
  "Before the table.",
  "",
  "| Choice | Notes |",
  "| --- | --- |",
  "| A | a **repeated** [value](https://example.com) |",
  "| B | a **repeated** value and emoji 🗺️ |",
  "",
  "After the table.",
].join("\n");

it("uses full-reply context and exact UTF-16 offsets, not the first matching cell or copied TSV", () => {
  const model = buildMobileTableCitationModel(fixture)!;
  const [table] = model.tables;
  expect(table?.text).toBe("Choice\nNotes\nA\na repeated value\nB\na repeated value and emoji 🗺️");
  expect(table?.links).toEqual(["https://example.com"]);
  const start = table!.text.lastIndexOf("repeated");
  const end = start + "repeated value".length;
  const mobile = mobileTableCitationSelector(model, table!, start, end)!;
  const desktopText =
    "Before the table.\nChoice\nNotes\nA\na repeated value\nB\na repeated value and emoji 🗺️\nAfter the table.";
  const desktopStart = desktopText.lastIndexOf("repeated");
  const desktop = createAssistantTextSelector(
    desktopText,
    desktopStart,
    desktopStart + "repeated value".length,
  )!;
  expect(mobile).toEqual(desktop);
  expect(
    expandAssistantCitationsForProvider(serializeAssistantCitation({ ...id, ...mobile })),
  ).toBe(expandAssistantCitationsForProvider(serializeAssistantCitation({ ...id, ...desktop })));
  expect(locateMobileTableCitation(model, mobile)).toEqual({ table, start, end });
  const point = table!.text.indexOf("🗺");
  expect(mobileTableCitationSelector(model, table!, point + 1, point + 2)).toBeNull();
});

it("selects only the requested characters across cells and rows, including a cell line break", () => {
  const model = buildMobileTableCitationModel("| A | B |\n| --- | --- |\n| two<br>lines | C |")!;
  const [table] = model.tables;
  expect(table?.text).toBe("A\nB\ntwo\nlines\nC");
  const start = table!.text.indexOf("B");
  const end = table!.text.indexOf("lines") + 2;
  const selector = mobileTableCitationSelector(model, table!, start, end)!;
  expect(selector.text).toBe("B\ntwo\nli");
  expect(locateMobileTableCitation(model, selector)).toEqual({ table, start, end });
});

it("retains the source segment for a table inside a closed details fold", () => {
  const model = buildMobileTableCitationModel(
    "Prose\n\n<details><summary>Open me</summary>\n\n" + fixture + "\n\n</details>",
  )!;
  const [table] = model.tables;
  expect(table?.path).toMatch(/^\d+\//);
  expect(model.text.slice(table!.replyStart, table!.replyStart + table!.text.length)).toBe(
    table!.text,
  );
});

it("does not mistake pipes inside code fences for a table", () => {
  expect(buildMobileTableCitationModel("```md\n| A | B |\n| --- | --- |\n```")).toBeNull();
});
