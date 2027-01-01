import { EDITORS, type EditorId } from "@t3tools/contracts/editor";
import { mSource, type M } from "gt-react";
import { editorLabelForPlatform, openInEditorMenuLabel } from "./editorLabels";

// Kept apart from forkEditorPreferences: editorLabels pulls in UI modules, which upstream's
// editorPreferences test does not mock.

/** Spoken name after opening; custom editors are named generically outside the picker. */
export function configuredEditorLabel(id: string, platform: string, resolve: M = mSource): string {
  const editor = EDITORS.find((candidate) => candidate.id === id);
  return editor ? editorLabelForPlatform(editor.id, platform, resolve) : "editor";
}

/** Prefer a configured picker label, otherwise use the available built-in editor or generic label. */
export function resolveConfiguredOpenInEditorMenuLabel(
  configuredLabel: string | undefined,
  availableEditors: readonly EditorId[],
  preferredEditor: string | null,
  resolve: M = mSource,
): string {
  return (
    configuredLabel ??
    openInEditorMenuLabel(
      availableEditors.find((editor) => editor === preferredEditor) ?? null,
      resolve,
    )
  );
}
