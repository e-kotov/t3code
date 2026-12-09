import { describe, expect, it } from "vite-plus/test";

import {
  buildMobileTableCitationDocument,
  mobileTableCitationHighlightScript,
  mobileTableCitationSelectionScript,
  readMobileTableCitationMessage,
  type MobileTableCitationCell,
} from "./mobileTableCitationDocument";

const token = "test-dialog";
const fixture: readonly (readonly MobileTableCitationCell[])[] = [
  [
    { text: "Name", start: 0, end: 4 },
    { text: "Notes", start: 5, end: 10 },
  ],
  [
    { text: "Same", start: 11, end: 15 },
    {
      text: "line\n<x> & tail",
      start: 16,
      end: 31,
      runs: [
        { text: "line", styles: ["emphasis"] },
        { text: "\n<x> & ", styles: ["code"] },
        { text: "tail", styles: ["strong"], linkId: 0 },
      ],
    },
  ],
  [
    { text: "Same", start: 32, end: 36 },
    { text: "last", start: 37, end: 41 },
  ],
];

function openTable() {
  const events: string[] = [];
  // oxlint-disable-next-line react/iframe-missing-sandbox -- Set the sandbox before attaching the isolated test frame.
  const frame = globalThis.document.createElement("iframe");
  frame.setAttribute("sandbox", "allow-same-origin");
  globalThis.document.body.append(frame);
  const window = frame.contentWindow as Window & typeof globalThis;
  const { document } = window;
  Object.defineProperty(window, "ReactNativeWebView", {
    value: { postMessage: (data: string) => events.push(data) },
  });
  document.open();
  document.write(buildMobileTableCitationDocument({ rows: fixture, token }));
  document.close();
  function select(start: Node, startOffset: number, end: Node, endOffset: number): string {
    const selection = window.getSelection()!;
    const range = document.createRange();
    range.setStart(start, startOffset);
    range.setEnd(end, endOffset);
    selection.removeAllRanges();
    selection.addRange(range);
    document.dispatchEvent(new window.Event("selectionchange"));
    return selection.toString();
  }
  return {
    document,
    window,
    select,
    lastMessage: () => readMobileTableCitationMessage(events.at(-1)!, token, 41),
    [Symbol.dispose]: () => frame.remove(),
  };
}

describe("mobile table citation document", () => {
  it("uses DOM endpoints across styled cells, excluding the next cell's empty boundary", () => {
    using table = openTable();
    const [first, notes, duplicate] = Array.from(table.document.querySelectorAll("td"));
    expect(notes?.textContent).toBe("line\n<x> & tail");
    expect(notes?.querySelector("x")).toBeNull();
    const text = table.select(first!.firstChild!, 2, duplicate!, 0);
    table.window.eval(mobileTableCitationSelectionScript(1, text));
    expect(table.lastMessage()).toEqual({ kind: "selection", requestId: 1, start: 13, end: 31 });
  });

  it("uses the actual duplicate cell after the native menu clears selection, but not after a new gesture", () => {
    using table = openTable();
    const duplicate = table.document.querySelectorAll("td")[2]!.firstChild!;
    const text = table.select(duplicate, 0, duplicate, 4);
    table.window.getSelection()!.removeAllRanges();
    table.window.eval(mobileTableCitationSelectionScript(2, text));
    expect(table.lastMessage()).toEqual({ kind: "selection", requestId: 2, start: 32, end: 36 });

    table.select(duplicate, 0, duplicate, 4);
    table.window.getSelection()!.removeAllRanges();
    table.document.dispatchEvent(new table.window.Event("pointerdown"));
    table.window.eval(mobileTableCitationSelectionScript(3, text));
    expect(table.lastMessage()).toEqual({ kind: "selection-missing", requestId: 3 });
  });

  it("paints only the target text ranges and clears on a newer request", () => {
    using table = openTable();
    const painted: string[] = [];
    Object.defineProperty(table.window.Range.prototype, "getClientRects", {
      value: function (this: Range) {
        painted.push(this.toString());
        return [{ left: 0, right: 12, top: 4, bottom: 20, width: 12, height: 16 }];
      },
    });
    table.window.eval(mobileTableCitationHighlightScript(4, 33, 39));
    expect(painted).toEqual(["ame", "la"]);
    expect(table.document.querySelector("#marks")?.childElementCount).toBe(2);
    expect(table.lastMessage()).toEqual({ kind: "highlight", requestId: 4, top: 4, bottom: 20 });

    table.window.eval(mobileTableCitationHighlightScript(5, 0, 0));
    table.window.eval(mobileTableCitationHighlightScript(4, 33, 39));
    expect(table.document.querySelector("#marks")?.childElementCount).toBe(0);
  });

  it("rejects foreign documents and invalid range messages", () => {
    const message = { kind: "selection", token, requestId: 6, start: 11, end: 15 };
    const read = (input: unknown) =>
      readMobileTableCitationMessage(JSON.stringify(input), token, 41);
    expect(read(message)).toEqual({ kind: "selection", requestId: 6, start: 11, end: 15 });
    expect(read({ ...message, token: "other-table" })).toBeNull();
    expect(read({ ...message, start: 11.5 })).toBeNull();
    expect(read({ ...message, end: 42 })).toBeNull();
    expect(read({ ...message, end: 11 })).toBeNull();
  });
});
