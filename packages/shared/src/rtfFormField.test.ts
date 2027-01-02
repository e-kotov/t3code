import { describe, expect, it } from "vite-plus/test";
import { rtfFormFieldChoices } from "./rtfFormField.ts";

const FIELD = String.raw`{\field{\*\fldinst { FORMDROPDOWN {\*\formfield{\fftype2CHOICE{\*\ffl Red}{\*\ffl Green}}}}}{\fldrslt RESULT}}`;

function shown(choice: string, result = "") {
  const source = FIELD.replace("CHOICE", choice).replace("RESULT", result);
  const entry = rtfFormFieldChoices(source)(source.indexOf("\\fldinst ") + 9);
  return typeof entry === "number" ? source.slice(entry, source.indexOf("}", entry)) : entry;
}

describe("RTF drop-down form fields", () => {
  it("finds the chosen entry, or the default one until an entry is picked", () => {
    expect(shown(String.raw`\ffres1`)).toBe("Green");
    expect(shown(String.raw`\ffres0\ffdefres1`)).toBe("Red");
    expect(shown(String.raw`\ffres25\ffdefres1`)).toBe("Green");
    expect(shown(String.raw`\ffdefres1`)).toBe("Green");
    expect(shown("")).toBe("Red");
    expect(shown(String.raw`\ffres2`)).toBeUndefined();
  });

  it("leaves a field alone when it caches result text", () => {
    expect(shown(String.raw`\ffres1`, String.raw`{\b  }{\*\bkmkstart colour}`)).toBe("Green");
    expect(shown(String.raw`\ffres1`, String.raw`{\comment hidden {\b words}}`)).toBe("Green");
    expect(shown(String.raw`\ffres1`, String.raw`{\comment hidden}Cached`)).toBeUndefined();
    for (const result of [
      "Green",
      String.raw`{\b \'fc}`,
      String.raw`\u252?`,
      String.raw`\~`,
      String.raw`\emdash`,
      String.raw`{\*\cs7 Green}`,
      String.raw`{\shp{\*\shpinst{\shptxt Green}}}`,
    ])
      expect(shown(String.raw`\ffres1`, result)).toBeUndefined();
  });

  it("ignores non-starred shape properties and bookmarks, but preserves real cached text", () => {
    for (const destination of ["sp", "bkmkstart", "bkmkend"]) {
      const metadata = `{\\${destination} invisible {\\b words}}`;
      expect(shown(String.raw`\ffres1`, metadata)).toBe("Green");
      expect(shown(String.raw`\ffres1`, metadata + "Cached")).toBeUndefined();
    }
    expect(
      shown(String.raw`\ffres1`, String.raw`{\shp{\*\shpinst{\shptxt Text}}}`),
    ).toBeUndefined();
  });

  it("stops at binary data whose length does not fit the document", () => {
    for (const length of ["-6", "-1", "99", "99999999999999999999"]) {
      expect(shown(String.raw`\ffres1`, String.raw`\bin${length} `)).toBeUndefined();
      expect(shown(String.raw`\ffres1\bin${length} `)).toBeUndefined();
    }
    expect(shown(String.raw`\ffres1`, String.raw`\bin3 {{{`)).toBe("Green");
  });
});

it("shows only valid check box states and preserves cached results", () => {
  const box = (choice: string, result = "") => {
    const source = String.raw`{\field{\*\fldinst FORMCHECKBOX {\*\formfield{\fftype1${choice}}}}{\fldrslt ${result}}}`;
    return rtfFormFieldChoices(source)(source.indexOf("\\fldinst ") + 9);
  };
  expect(box(String.raw`\ffres0\ffdefres1`)).toBe("☐");
  expect(box(String.raw`\ffres1`)).toBe("☒");
  expect(box(String.raw`\ffres25\ffdefres1`)).toBe("☒");
  expect(box("")).toBe("☐");
  for (const choice of [
    String.raw`\ffres2`,
    String.raw`\ffres-1`,
    String.raw`\ffres25\ffdefres2`,
    String.raw`\ffres`,
  ])
    expect(box(choice)).toBeUndefined();
  expect(box(String.raw`\ffres1`, "cached")).toBeUndefined();
  expect(box(String.raw`\ffres1`, String.raw`{\comment invisible}`)).toBe("☒");
  expect(box(String.raw`\ffres1`, String.raw`{\comment invisible}cached`)).toBeUndefined();
  for (const destination of ["sp", "bkmkstart", "bkmkend"]) {
    const metadata = `{\\${destination} invisible}`;
    expect(box(String.raw`\ffres1`, metadata)).toBe("☒");
    expect(box(String.raw`\ffres0`, metadata)).toBe("☐");
    expect(box(String.raw`\ffres1`, metadata + "cached")).toBeUndefined();
  }
  const nestedField = String.raw`{\field{\*\fldinst SYMBOL 109}{\fldrslt x}}`;
  const nestedComment = String.raw`{\comment {\comment ${nestedField}}}`;
  expect(box(String.raw`\ffres1`, nestedComment)).toBe("☒");
  expect(box(String.raw`\ffres0`, nestedComment.repeat(1000))).toBe("☐");
  expect(box(String.raw`\ffres1`, nestedComment + "cached")).toBeUndefined();
  expect(box(String.raw`\ffres1`, nestedField)).toBeUndefined();
  expect(box(String.raw`\ffres1`, nestedComment + nestedField)).toBeUndefined();
  expect(shown(String.raw`\ffres1`, nestedComment)).toBe("Green");
});
