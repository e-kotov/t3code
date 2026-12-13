import { describe, expect, it } from "@effect/vitest";
import {
  createAssistantTextSelector,
  findAssistantCitationText,
} from "@t3tools/shared/assistantCitations";

import { markdownParts } from "../markdown/markdownDocument.ts";
import {
  buildCitationTextModel,
  citationSelectorForTableCell,
  citationSelectorsByPart,
  citationTextSelector,
  tableSelectionInMessage,
} from "./forkCitationText.ts";

const table = [
  "Before the table.",
  "",
  "| Choice | Notes |",
  "| --- | --- |",
  "| A | a **repeated** [value](https://example.com) |",
  "| B | a **repeated** value and emoji 🗺️ |",
  "",
  "After the table.",
].join("\n");

const desktopText = [
  "Before the table.",
  "Choice",
  "Notes",
  "A",
  "a repeated value",
  "B",
  "a repeated value and emoji 🗺️",
  "After the table.",
].join("\n");

describe("forkCitationText", () => {
  it("renders blocks and table cells like apps/mobile and desktop", () => {
    const model = buildCitationTextModel(table);
    expect(model.text).toBe(desktopText);
    const cells = model.passages.filter((passage) => passage.table !== undefined);
    expect(cells.map((cell) => cell.text)).toEqual([
      "Choice",
      "Notes",
      "A",
      "a repeated value",
      "B",
      "a repeated value and emoji 🗺️",
    ]);
    expect(cells[3]?.table).toEqual({ index: 0, row: 1, column: 1 });
    for (const passage of model.passages) {
      expect(model.text.slice(passage.start, passage.end)).toBe(passage.text);
    }
  });

  it("cites a repeated cell value with the same selector desktop makes", () => {
    const model = buildCitationTextModel(table);
    const start = model.text.lastIndexOf("repeated");
    const end = start + "repeated value".length;
    const selector = citationTextSelector(model, start, end);
    const desktopStart = desktopText.lastIndexOf("repeated");
    const desktopEnd = desktopStart + "repeated value".length;
    expect(selector).toEqual(createAssistantTextSelector(desktopText, desktopStart, desktopEnd));
    expect(findAssistantCitationText(model.text, selector!)).toEqual({ start, end });
    const point = model.text.indexOf("🗺");
    expect(citationTextSelector(model, point + 1, point + 2)).toBeNull();
  });

  it("uses the native cell coordinates and range to cite the second repeated phrase", () => {
    const selection = {
      tableIndex: 0,
      tableCount: 1,
      row: 2,
      column: 1,
      cellText: "a repeated value and emoji 🗺️",
      start: 2,
      end: 16,
    };
    const selector = citationSelectorForTableCell(table, selection);
    expect(selector?.text).toBe("repeated value");
    const start = desktopText.lastIndexOf("repeated");
    expect(findAssistantCitationText(desktopText, selector!)).toEqual({ start, end: start + 14 });
    expect(citationSelectorForTableCell(table, { ...selection, row: 1 })).toBeNull();
    expect(citationSelectorForTableCell(table, { ...selection, end: 99 })).toBeNull();
  });

  it("cites a native drag between partial cells across rows and jumps to that exact range", () => {
    const selection = {
      tableIndex: 0,
      tableCount: 1,
      row: 1,
      column: 1,
      cellText: "a repeated value\nB\na repeated value and emoji 🗺️",
      start: 2,
      end: "a repeated value\nB\na repeated".length,
    };
    const quote = "repeated value\nB\na repeated";
    const selector = citationSelectorForTableCell(table, selection);
    expect(selector?.text).toBe(quote);
    const start = desktopText.indexOf(quote);
    expect(findAssistantCitationText(desktopText, selector!)).toEqual({
      start,
      end: start + quote.length,
    });
    expect(citationSelectorForTableCell(table.replace("| B |", "| C |"), selection)).toBeNull();
    expect(citationSelectorForTableCell(table, { ...selection, start: 17 })).toBeNull();
    expect(citationSelectorForTableCell(table, { ...selection, end: 17 })).toBeNull();
  });

  it("skips empty cells and keeps line breaks in native cross-column quotes", () => {
    const source = "| A | B | C |\n| --- | --- | --- |\n| left<br>side | | right |";
    const selection = {
      tableIndex: 0,
      tableCount: 1,
      row: 1,
      column: 0,
      cellText: "left\nside\nright",
      start: 5,
      end: 13,
    };
    expect(citationSelectorForTableCell(source, selection)?.text).toBe("side\nrig");
    const nextBlock = source + "\n\nAfter";
    const outside = { ...selection, cellText: selection.cellText + "\nAfter", end: 21 };
    expect(citationSelectorForTableCell(nextBlock, outside)).toBeNull();
  });

  it("keeps the first duplicate fare distinct when native layout has image decoration", () => {
    const source = [
      "| Row | Fare |",
      "| --- | --- |",
      "| A | fare ![note](note.png)&euro;5 |",
      "| B | fare €5 |",
    ].join("\n");
    const model = buildCitationTextModel(source);
    const selection = {
      tableIndex: 0,
      tableCount: 1,
      row: 1,
      column: 1,
      cellText: "fare €5",
      start: 5,
      end: 7,
    };
    const quote = citationSelectorForTableCell(source, selection);
    const start = model.text.indexOf("€5");
    expect(quote?.text).toBe("€5");
    expect(findAssistantCitationText(model.text, quote!)).toEqual({ start, end: start + 2 });
    expect(citationSelectorsByPart([source], quote!)[0]?.prefix).toContain("A fare ");
    expect(
      citationSelectorForTableCell(source, { ...selection, cellText: "fare \uFFFC€5" }),
    ).toBeNull();
  });

  it("preserves the table occurrence when a block image split identical tables into two views", () => {
    const part = "| Name | Detail |\n| --- | --- |\n| A | repeated value |";
    const before = `${part}\n\n![image](example.png)\n\n`;
    const document = before + part;
    const view = markdownParts(document).at(-1);
    if (view?.kind !== "markdown") throw new Error("Missing the second table's Markdown view");
    const selection = {
      tableIndex: 0,
      tableCount: 1,
      row: 1,
      column: 1,
      cellText: "repeated value",
      start: 0,
      end: 14,
    };
    const mapped = tableSelectionInMessage(document, view.text, view.line, selection);
    expect(mapped).toMatchObject({ tableIndex: 1, tableCount: 2 });
    const rendered = buildCitationTextModel(document).text;
    const selector = citationSelectorForTableCell(document, mapped!);
    const start = rendered.lastIndexOf("repeated");
    expect(findAssistantCitationText(rendered, selector!)).toEqual({ start, end: start + 14 });
  });

  it("highlights only the Markdown part containing the cited occurrence across an image", () => {
    const source = "First repeated value\nSecond repeated value";
    const start = source.lastIndexOf("repeated");
    const citation = createAssistantTextSelector(source, start, start + "repeated value".length)!;
    const byPart = citationSelectorsByPart(
      ["First repeated value", null, "Second **repeated** value"],
      citation,
    );
    expect(byPart).toEqual([
      null,
      null,
      createAssistantTextSelector("Second repeated value", 7, 21),
    ]);
  });

  it("keeps a cell line break and selects across cells", () => {
    const model = buildCitationTextModel("| A | B |\n| --- | --- |\n| two<br>lines | C |");
    expect(model.text).toBe("A\nB\ntwo\nlines\nC");
    const start = model.text.indexOf("B");
    const end = model.text.indexOf("lines") + 2;
    expect(citationTextSelector(model, start, end)?.text).toBe("B\ntwo\nli");
  });

  it.each(["<br>", "<br/>", "<BR />"])("cites native text on either side of %s", (tag) => {
    const markdown = `| A | B |\n| --- | --- |\n| two${tag}lines | C |`;
    const cell = { tableIndex: 0, tableCount: 1, row: 1, column: 0, cellText: "two\nlines" };
    expect(citationSelectorForTableCell(markdown, { ...cell, start: 0, end: 3 })?.text).toBe("two");
    expect(citationSelectorForTableCell(markdown, { ...cell, start: 4, end: 9 })?.text).toBe(
      "lines",
    );
    expect(citationSelectorForTableCell(markdown, { ...cell, start: 0, end: 9 })?.text).toBe(
      "two\nlines",
    );
    expect(
      citationSelectorForTableCell(markdown, {
        ...cell,
        cellText: `two${tag}lines`,
        start: 0,
        end: 3,
      }),
    ).toBeNull();
  });

  it("drops markup, images, mermaid and folds' tags but keeps code and list text", () => {
    const model = buildCitationTextModel(
      [
        "# Title #",
        "",
        "Some *emphasis*, `code`, snake_case_name and [a link][id].",
        "",
        "![diagram](image.png)",
        "",
        "<details><summary>More</summary>",
        "",
        "- [x] done item",
        "  continued",
        "1. second",
        "",
        "</details>",
        "",
        "```mermaid",
        "flowchart TD",
        "```",
        "",
        "```ts",
        "const pipe = 'a | b';",
        "```",
        "",
        "> quoted &amp; escaped \\*star\\*",
        "",
        "[id]: https://example.com",
      ].join("\n"),
    );
    expect(model.text).toBe(
      [
        "Title",
        "Some emphasis, code, snake_case_name and a link.",
        "done item\ncontinued",
        "second",
        "const pipe = 'a | b';",
        "quoted & escaped *star*",
      ].join("\n"),
    );
  });

  it("reads formulas as the TeX other clients render", () => {
    const model = buildCitationTextModel("Energy $E=mc^2$ holds.");
    expect(model.text).toBe("Energy \\(E=mc^2\\) holds.");
  });

  it("does not read pipes in a code fence as a table", () => {
    const model = buildCitationTextModel("```md\n| A | B |\n| --- | --- |\n```");
    expect(model.passages.some((passage) => passage.table !== undefined)).toBe(false);
  });
});
