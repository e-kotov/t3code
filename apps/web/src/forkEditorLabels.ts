import { EDITORS } from "@t3tools/contracts/editor";
import { mSource, type M } from "gt-react";
import { editorLabelForPlatform } from "./editorLabels";

// Kept apart from forkEditorPreferences: editorLabels pulls in UI modules, which upstream's
// editorPreferences test does not mock.

/** Spoken name after opening; custom editors are named generically outside the picker. */
export function configuredEditorLabel(id: string, platform: string, resolve: M = mSource): string {
  const editor = EDITORS.find((candidate) => candidate.id === id);
  return editor ? editorLabelForPlatform(editor.id, platform, resolve) : "editor";
}
