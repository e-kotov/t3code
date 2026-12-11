import { describe, expect, it } from "@effect/vitest";
import {
  createAssistantTextSelector,
  findAssistantCitationText,
} from "@t3tools/shared/assistantCitations";

import {
  buildCitationTextModel,
  citationSelectorsByPart,
  citationTextSelector,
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
