import { describe, expect, it } from "vite-plus/test";
import {
  privatePasteFits,
  privatePasteReplacement,
  privatePasteResult,
  safePrivatePasteAliases,
} from "./forkPrivatePasteText.ts";

describe("Nitro private paste replacement", () => {
  it("separates references from neighboring identifier characters", () => {
    expect(
      privatePasteReplacement({ before: "a", after: "b" }, "", ["TEST (saved in file)"]),
    ).toEqual({ text: "a TEST (saved in file) b", cursor: 23 });
  });

  it("preserves ordinary surrounding text when no reference could be saved", () => {
    expect(privatePasteReplacement({ before: "a", after: "b" }, "note", [])).toEqual({
      text: "anoteb",
      cursor: 5,
    });
  });

  it("does not reserve room by silently removing draft text", () => {
    const paste = { text: "note", secrets: [{}] };
    expect(privatePasteFits({ before: "a", after: "b" }, paste, 120_000)).toBe(true);
    expect(privatePasteFits({ before: "a".repeat(119_950), after: "b" }, paste, 120_000)).toBe(
      false,
    );
  });

  it("allows four normal keys in both an empty draft and substantial surrounding text", () => {
    const paste = { text: "", secrets: [{}, {}, {}, {}] };
    const refs = ["REF_A", "REF_B", "REF_C", "REF_D"];
    for (const before of ["", "a".repeat(110_000)]) {
      const target = { before, after: "" };
      expect(privatePasteFits(target, paste, 120_000)).toBe(true);
      expect(privatePasteResult(target, paste.text, before, refs, 120_000)).toMatchObject({
        kind: "full",
        text: [before, ...refs].filter(Boolean).join(" "),
      });
    }
  });

  it("keeps all saved references and preserves the prior draft when actual paths overflow", () => {
    const target = { before: "before", after: "after" };
    const previous = "before selected after";
    const refs = ["KEY_A", "KEY_B"];
    expect(privatePasteResult(target, "new".repeat(50), previous, refs, 50)).toMatchObject({
      kind: "references-only",
      text: "before selected after KEY_A KEY_B",
    });
    expect(privatePasteResult(target, "new".repeat(50), previous, refs, 25)).toEqual({
      kind: "copy",
      text: "KEY_A KEY_B",
    });
  });

  it("uses safe aliases for credential-shaped or embedded values before displaying names", () => {
    const fakeValue = "syntheticAA1Lower";
    const fakeCredentialName = "syntheticBB2Lower";
    const input = [
      { name: "API_KEY", value: fakeValue },
      { name: "OTHER_" + fakeValue, value: "differentCC3Lower" },
      { name: fakeCredentialName, value: "differentDD4Lower" },
    ];
    const safe = safePrivatePasteAliases(input, (name) => name === fakeCredentialName);
    expect(safe.map(({ name }) => name)).toEqual(["API_KEY", "PASTED_SECRET", "PASTED_SECRET"]);
    expect(safe.map(({ value }) => value)).toEqual(input.map(({ value }) => value));
  });
});
