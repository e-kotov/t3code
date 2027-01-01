import { mSource, type M } from "gt-react";
import { expect, it } from "vite-plus/test";
import { configuredEditorLabel, resolveConfiguredOpenInEditorMenuLabel } from "./forkEditorLabels";

it("names opened editors for screen reader announcements", () => {
  expect(configuredEditorLabel("vscode", "MacIntel")).toBe("VS Code");
  expect(configuredEditorLabel("file-manager", "MacIntel")).toBe("Finder");
  expect(configuredEditorLabel("custom-editor", "MacIntel")).toBe("editor");
});

it("uses configured labels even when empty, then available editor labels or the generic menu label", () => {
  const label = resolveConfiguredOpenInEditorMenuLabel;
  expect(label("Open in Winc", ["vscode"], "vscode")).toBe("Open in Winc");
  expect(label("", ["vscode"], "vscode")).toBe("");
  expect(label(undefined, ["vscode", "zed"], "vscode")).toBe("Open in VS Code");
  expect(label(undefined, ["vscode"], "zed")).toBe("Open in editor");
  expect(label(undefined, ["file-manager"], "file-manager")).toBe("Open in editor");
  expect(label(undefined, [], null)).toBe("Open in editor");
  let calls = 0;
  const resolve: M = (message, values) => {
    calls++;
    return mSource(message, values);
  };
  expect(label(undefined, ["vscode"], "vscode", resolve)).toBe("Open in VS Code");
  expect(calls).toBe(1);
  expect(label("Custom", ["vscode"], "vscode", resolve)).toBe("Custom");
  expect(calls).toBe(1);
});
