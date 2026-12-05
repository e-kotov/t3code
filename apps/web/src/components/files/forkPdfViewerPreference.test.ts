import { describe, expect, it } from "vite-plus/test";
import { allowsNativePdfViewer, nextPdfViewerSource } from "./forkPdfViewerPreference";

describe("allowsNativePdfViewer", () => {
  it("keeps browsers on their own viewer and the desktop on pdf.js unless chosen", () => {
    expect(allowsNativePdfViewer(false, false)).toBe(true);
    expect(allowsNativePdfViewer(true, false)).toBe(false);
    expect(allowsNativePdfViewer(true, true)).toBe(true);
    expect(allowsNativePdfViewer(false, false, false)).toBe(false);
    expect(allowsNativePdfViewer(true, true, false)).toBe(true);
  });
});

describe("nextPdfViewerSource", () => {
  it("keeps the first URL across renewals and takes the current one on a viewer switch", () => {
    const shown = { native: false, src: "https://host/asset?grant=first" };
    expect(nextPdfViewerSource(shown, false, "https://host/asset?grant=renewed")).toBe(shown);
    expect(nextPdfViewerSource(shown, true, "https://host/asset?grant=renewed")).toEqual({
      native: true,
      src: "https://host/asset?grant=renewed",
    });
  });
});
