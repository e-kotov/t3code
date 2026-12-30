import { describe, expect, it } from "vite-plus/test";

import { truncate } from "./String.ts";
import { graphemePrefixByCodePoints } from "./graphemes.ts";

describe("truncate", () => {
  it("cuts by Unicode code point so emoji stay whole", () => {
    expect(truncate("👍👍👍", 5)).toBe("👍👍👍");
    expect(truncate("👍👍👍👍", 3)).toBe("👍👍👍...");
  });

  it("drops whitespace at the cut before the ellipsis", () => {
    expect(truncate("hello world", 6)).toBe("hello...");
  });
});

describe("graphemePrefixByCodePoints", () => {
  it("preserves fitting text and the existing cluster-aware boundary", () => {
    expect(graphemePrefixByCodePoints("", 0)).toBe("");
    expect(graphemePrefixByCodePoints("abc", 3)).toBe("abc");
    expect(graphemePrefixByCodePoints("👍abc", 5)).toBe("👍abc");
    expect(graphemePrefixByCodePoints("👍abc", 4)).toBe("👍abc");
    expect(graphemePrefixByCodePoints("👍abc", 2)).toBe("👍a");
    expect(graphemePrefixByCodePoints("a\u0301b", 1)).toBe("a");
    expect(graphemePrefixByCodePoints("xa\u0301b", 2)).toBe("x");
    expect(graphemePrefixByCodePoints("abc", 0)).toBe("");
  });
});
