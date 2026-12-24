import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { expect, it, vi } from "vite-plus/test";
import { openSavedConfiguredEditor } from "./forkLocalEditorActions";
import {
  editorPreferencesKey,
  EMPTY_EDITOR_PREFERENCES,
  EditorPreferences,
} from "./forkEditorPreferences";
import { setLocalStorageItem } from "./hooks/useLocalStorage";
const environmentId = EnvironmentId.make("mac");
function setup() {
  localStorage.clear();
  return {
    invoke: vi.fn().mockResolvedValue(AsyncResult.success(undefined)),
    [Symbol.dispose]() {
      localStorage.clear();
    },
  };
}
it("leaves existing behavior untouched when no editor configuration has been saved", async () => {
  using state = setup();
  const { invoke } = state;
  expect(await openSavedConfiguredEditor(environmentId, ["vscode"], "/project", invoke)).toBeNull();
  expect(invoke).not.toHaveBeenCalled();
});
it("uses saved custom commands for file actions and does not borrow another environment's settings", async () => {
  using state = setup();
  const { invoke } = state;
  const custom = {
    id: "custom:test",
    name: "My editor",
    command: "editor",
    args: ["{path}:{line}"],
    remoteUrl: "",
    enabled: true,
  };
  setLocalStorageItem(
    editorPreferencesKey(environmentId, false),
    { ...EMPTY_EDITOR_PREFERENCES, custom: [custom], preferred: custom.id },
    EditorPreferences,
  );
  expect(
    await openSavedConfiguredEditor(environmentId, [], "/project/file.ts:8", invoke, "/project"),
  ).toMatchObject({ _tag: "Success", value: custom.id });
  expect(invoke).toHaveBeenCalledWith({
    environmentId,
    input: {
      editor: "custom",
      cwd: "/project/file.ts:8",
      projectRoot: "/project",
      customEditor: { name: custom.name, command: custom.command, args: custom.args },
    },
  });
  for (const [uri, cwd, position] of [
    ["file:///work/read%20me.md", "/work/read me.md", {}],
    ["file:///work/report.txt:12", "/work/report.txt:12", {}],
    ["file:///work/report.txt:12#L5C3", "/work/report.txt:12", { line: 5, column: 3 }],
  ] as const) {
    await openSavedConfiguredEditor(environmentId, [], uri, invoke);
    expect(invoke).toHaveBeenLastCalledWith({
      environmentId,
      input: {
        editor: "custom",
        cwd,
        position,
        customEditor: { name: custom.name, command: custom.command, args: custom.args },
      },
    });
  }
  expect(
    await openSavedConfiguredEditor(EnvironmentId.make("gwdg"), [], "/project", invoke),
  ).toBeNull();
});
it("does not fall back to a hidden editor", async () => {
  using state = setup();
  const { invoke } = state;
  setLocalStorageItem(
    editorPreferencesKey(environmentId, false),
    { ...EMPTY_EDITOR_PREFERENCES, builtIns: [{ id: "vscode", visibility: "hide" }] },
    EditorPreferences,
  );
  expect(
    (await openSavedConfiguredEditor(environmentId, ["vscode"], "/project", invoke))?._tag,
  ).toBe("Failure");
  expect(invoke).not.toHaveBeenCalled();
});

it("preserves the project root when opening files in a configured built-in editor", async () => {
  using state = setup();
  const { invoke } = state;
  setLocalStorageItem(
    editorPreferencesKey(environmentId, false),
    { ...EMPTY_EDITOR_PREFERENCES, preferred: "vscode" },
    EditorPreferences,
  );
  expect(
    await openSavedConfiguredEditor(
      environmentId,
      ["vscode"],
      "/project/file.ts:8",
      invoke,
      "/project",
    ),
  ).toMatchObject({ _tag: "Success", value: "vscode" });
  expect(invoke).toHaveBeenCalledExactlyOnceWith({
    environmentId,
    input: { editor: "vscode", cwd: "/project/file.ts:8", projectRoot: "/project" },
  });
  for (const [uri, cwd, position] of [
    ["file:///work/read%20me.md", "/work/read me.md", {}],
    ["file:///work/report.txt:12", "/work/report.txt:12", {}],
    ["file:///work/report.txt:12#L5C3", "/work/report.txt:12", { line: 5, column: 3 }],
  ] as const) {
    await openSavedConfiguredEditor(environmentId, ["vscode"], uri, invoke, "/project");
    expect(invoke).toHaveBeenLastCalledWith({
      environmentId,
      input: { editor: "vscode", cwd, position, projectRoot: "/project" },
    });
  }
});
