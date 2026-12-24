import * as Schema from "effect/Schema";
import { describe, expect, it } from "vite-plus/test";

import {
  buildRemoteOpenUrl,
  EditorId,
  LaunchEditorInput,
  REMOTE_CAPABLE_EDITOR_IDS,
} from "../editor.ts";

const decodeEditorId = Schema.decodeUnknownSync(EditorId);
const decodeLaunchEditorInput = Schema.decodeUnknownSync(LaunchEditorInput);

describe("fork editor contracts", () => {
  it.each(["positron", "gram"])("accepts %s in editor RPC requests", (editor) => {
    expect(decodeEditorId(editor)).toBe(editor);
    expect(decodeLaunchEditorInput({ editor, cwd: "/my project" })).toEqual({
      editor,
      cwd: "/my project",
    });
    expect(REMOTE_CAPABLE_EDITOR_IDS).toContain(editor);
  });

  it("builds Positron's VS Code remote URI with encoded paths", () => {
    expect(
      buildRemoteOpenUrl({
        editor: "positron",
        host: "buildhost",
        absolutePath: "/home/me/my project/#results",
      }),
    ).toBe(
      "positron://vscode-remote/ssh-remote+buildhost/home/me/my%20project/%23results?windowId=_blank",
    );
  });

  it("builds Gram's SSH URI with encoded host and path segments", () => {
    expect(
      buildRemoteOpenUrl({
        editor: "gram",
        host: "my host",
        absolutePath: "/home/me/my project/#results",
      }),
    ).toBe("gram://ssh/my%20host/home/me/my%20project/%23results");
    expect(buildRemoteOpenUrl({ editor: "gram", host: "buildhost", absolutePath: "repo" })).toBe(
      "gram://ssh/buildhost/repo",
    );
  });
});
