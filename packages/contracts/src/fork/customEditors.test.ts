import * as Schema from "effect/Schema";
import { describe, expect, it } from "vite-plus/test";
import { LaunchEditorInput } from "../editor.ts";
const decodeLaunchEditorInput = Schema.decodeUnknownSync(LaunchEditorInput);
import { buildCustomEditorUrl, customEditorArguments } from "./customEditorTemplates.ts";

it("accepts a custom executable without widening the detected-editor catalog", () => {
  const input = {
    cwd: "/my project/ notes.txt ",
    editor: "custom",
    customEditor: {
      name: "My editor",
      command: "/tools/editor",
      args: ["--goto", "{path}:{line}"],
    },
  };
  expect(decodeLaunchEditorInput(input)).toEqual(input);
  for (const position of [{}, { line: 5, column: 3 }]) {
    expect(decodeLaunchEditorInput({ ...input, position })).toEqual({ ...input, position });
  }
  expect(() => decodeLaunchEditorInput({ cwd: "/repo", editor: "custom" })).toThrow();
  expect(() => decodeLaunchEditorInput({ ...input, editor: "anything" })).toThrow();
});

it("preserves spaces, quotes, Unicode and shell metacharacters as literal argv values", () => {
  expect(
    customEditorArguments(["{path}", "{line}", "{column}"], "/work/report.txt:12", {}),
  ).toEqual(["/work/report.txt:12", "1", "1"]);
  expect(
    customEditorArguments(["{path}", "{line}", "{column}"], "/work/report.txt:12", {
      line: 5,
      column: 3,
    }),
  ).toEqual(["/work/report.txt:12", "5", "3"]);

  expect(
    customEditorArguments(
      ["--goto", "{path}:{line}:{column}", "$(do-not-run)"],
      '/my project/é "$file.ts:12:4',
    ),
  ).toEqual(["--goto", '/my project/é "$file.ts:12:4', "$(do-not-run)"]);
  expect(customEditorArguments(["--new-window"], "C:\\my project\\file.ts:8")).toEqual([
    "--new-window",
    "C:\\my project\\file.ts",
  ]);
  expect(customEditorArguments(["--line", "{line}"], "/project")).toEqual([
    "--line",
    "1",
    "/project",
  ]);
});

describe("custom SSH URL templates", () => {
  it("encodes path segments and query values without losing line positions", () => {
    expect(
      buildCustomEditorUrl("gram://ssh/{host}{path}", "buildhost", "/my project/#results:3:2"),
    ).toBe("gram://ssh/buildhost/my%20project/%23results");
    expect(
      buildCustomEditorUrl(
        "myeditor://ssh/{host}?path={pathQuery}&line={line}&column={column}",
        "buildhost",
        "/my project/#results:3:2",
      ),
    ).toBe("myeditor://ssh/buildhost?path=%2Fmy%20project%2F%23results&line=3&column=2");
  });
  it.each(["file", "javascript", "data", "shell", "http", "https", "ms-settings"])(
    "rejects %s links",
    (scheme) => {
      expect(buildCustomEditorUrl(`${scheme}://{host}{path}`, "buildhost", "/a")).toBeUndefined();
    },
  );
  it.each(["user@host", "host:22", "host/path", "host?query", "host\n"])(
    "rejects malformed SSH hosts: %j",
    (host) => {
      expect(buildCustomEditorUrl("myeditor://ssh/{host}{path}", host, "/a")).toBeUndefined();
    },
  );
  it.each([
    "myeditor://ssh/{host}",
    "myeditor://ssh/{path}",
    "myeditor://user:secret@ssh/{host}{path}",
    "{scheme}://ssh/{host}{path}",
    "myeditor://ssh/{host}{path}/{unknown}",
  ])("rejects invalid templates: %s", (template) => {
    expect(buildCustomEditorUrl(template, "buildhost", "/a")).toBeUndefined();
  });
});
