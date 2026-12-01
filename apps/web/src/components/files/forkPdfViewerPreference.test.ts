import { customEditorArguments, LaunchEditorInput } from "@t3tools/contracts";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "vite-plus/test";
import { allowsNativePdfViewer, previewAppLaunchInput } from "./forkPdfViewerPreference";

const isLaunchEditorInput = Schema.is(LaunchEditorInput);

describe("allowsNativePdfViewer", () => {
  it("keeps browsers on their own viewer and the desktop on pdf.js unless chosen", () => {
    expect(allowsNativePdfViewer(false, false)).toBe(true);
    expect(allowsNativePdfViewer(true, false)).toBe(false);
    expect(allowsNativePdfViewer(true, true)).toBe(true);
  });
});

describe("previewAppLaunchInput", () => {
  it("passes a path with spaces, brackets and umlauts to Preview as one argument", () => {
    const path = "/Users/me/oekotest/Einzeltest - Test_ Kartoffelkloßteig [2026-11-20].pdf";
    const input = previewAppLaunchInput(path);
    expect(isLaunchEditorInput(input)).toBe(true);
    if (input.editor !== "custom") throw new Error("expected a custom launch");
    expect(input.customEditor.command).toBe("open");
    expect(customEditorArguments(input.customEditor.args, input.cwd, input.position)).toEqual([
      "-a",
      "Preview",
      path,
    ]);
  });

  it("keeps a trailing :<digits> as part of the file name", () => {
    const path = "/tmp/report:12.pdf:3";
    const input = previewAppLaunchInput(path);
    if (input.editor !== "custom") throw new Error("expected a custom launch");
    expect(customEditorArguments(input.customEditor.args, input.cwd, input.position)).toEqual([
      "-a",
      "Preview",
      path,
    ]);
  });
});
