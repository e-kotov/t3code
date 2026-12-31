import { describe, expect, it } from "vite-plus/test";

import {
  inferProjectTitleFromPath,
  isUnrepresentablePickedProjectPath,
  resolveFolderPickerInitialPath,
  resolveProjectPathForDispatch,
} from "./projects.ts";

describe("resolveProjectPathForDispatch", () => {
  it("collapses dot segments in a typed absolute path so the project is not named ..", () => {
    const path = resolveProjectPathForDispatch("/home/me/code/app/..", null, "Linux");
    expect(path).toBe("/home/me/code");
    expect(inferProjectTitleFromPath(path)).toBe("code");
    expect(resolveProjectPathForDispatch("/home/me/./code/../app/", "/workspace", "Linux")).toBe(
      "/home/me/app",
    );
    expect(resolveProjectPathForDispatch("C:\\Users\\me\\app\\..", null, "Win32")).toBe(
      "C:\\Users\\me",
    );
    expect(resolveProjectPathForDispatch("//server/share/app/..", null, "win32")).toBe(
      "//server/share",
    );
    expect(inferProjectTitleFromPath("//server/share")).toBe("share");
    expect(resolveProjectPathForDispatch("///home/me/../other", null, "Linux")).toBe("/home/other");
  });
});

describe("resolveFolderPickerInitialPath", () => {
  it.each([
    ["/workspace/demo /", "/workspace/demo /"],
    ["./demo /", undefined],
    ["./demo ", undefined],
    ["./demo /child/..", undefined],
  ])("keeps literal trailing folder whitespace in %j", (browseDirectoryPath, browseParentPath) => {
    expect(
      resolveFolderPickerInitialPath({
        browseDirectoryPath,
        browseParentPath,
        currentProjectCwd: "/workspace",
        platform: "Linux",
      }),
    ).toBe("/workspace/demo ");
  });

  it("does not relax the stricter registration check for a picked folder", () => {
    expect(isUnrepresentablePickedProjectPath("/workspace/demo ", "Linux")).toBe(true);
    expect(isUnrepresentablePickedProjectPath("/workspace/demo /", "Linux")).toBe(true);
    expect(isUnrepresentablePickedProjectPath("/workspace/demo /child", "Linux")).toBe(false);
    expect(isUnrepresentablePickedProjectPath("/workspace/demo /child/..", "Linux")).toBe(true);
    for (const path of [
      "C:\\Users\\me\\inbox ",
      "C:\\Users\\me\\inbox\u3000",
      "C:\\Users\\me\\inbox\u3000\\",
      "C:\\Users\\me\\inbox\u3000\\child\\..",
    ]) {
      expect(isUnrepresentablePickedProjectPath(path, "Win32"), path).toBe(true);
    }
    expect(isUnrepresentablePickedProjectPath("C:\\demo\u3000\\child\\", "Win32")).toBe(false);
    expect(resolveProjectPathForDispatch(" /workspace/demo ", null, "Linux")).toBe(
      "/workspace/demo",
    );
  });
});
