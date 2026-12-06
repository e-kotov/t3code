import { DEFAULT_RESOLVED_KEYBINDINGS } from "@t3tools/shared/keybindings";
import { describe, expect, it } from "vite-plus/test";

import { resolveShortcutCommand } from "../../keybindings";
import {
  sidebarProjectScopeKeyFor,
  toggleSidebarProjectScope,
} from "./sidebarProjectFilterShortcut.logic";

// macOS reports Option+F as "ƒ"; the physical code still names the letter.
const optionCommandF = {
  key: "ƒ",
  code: "KeyF",
  metaKey: true,
  ctrlKey: false,
  shiftKey: false,
  altKey: true,
};
const ctrlAltF = { ...optionCommandF, key: "f", metaKey: false, ctrlKey: true };

const resolve = (event: typeof optionCommandF, platform: string, terminalFocus = false) =>
  resolveShortcutCommand(event, DEFAULT_RESOLVED_KEYBINDINGS, {
    platform,
    context: { terminalFocus, editableFocus: false },
  });

describe("sidebar.filterByProject default binding", () => {
  it("binds Option+Command+F on macOS and Ctrl+Alt+F elsewhere", () => {
    expect(resolve(optionCommandF, "MacIntel")).toBe("sidebar.filterByProject");
    expect(resolve(ctrlAltF, "Linux x86_64")).toBe("sidebar.filterByProject");
  });

  it("works from a focused terminal on macOS but leaves Ctrl+Alt+F to terminals elsewhere", () => {
    expect(resolve(optionCommandF, "MacIntel", true)).toBe("sidebar.filterByProject");
    expect(resolve(ctrlAltF, "Linux x86_64", true)).not.toBe("sidebar.filterByProject");
  });
});

describe("toggleSidebarProjectScope", () => {
  it("narrows to the project when the scope does not include it", () => {
    expect(toggleSidebarProjectScope([], "a")).toEqual(["a"]);
    expect(toggleSidebarProjectScope(["b", "c"], "a")).toEqual(["a"]);
  });

  it("clears a scope that includes the project, like the thread menu", () => {
    expect(toggleSidebarProjectScope(["a"], "a")).toEqual([]);
    expect(toggleSidebarProjectScope(["b", "a"], "a")).toEqual([]);
  });
});

describe("sidebarProjectScopeKeyFor", () => {
  const groups = [
    {
      projectKey: "app",
      archived: false,
      memberProjectRefs: [
        { environmentId: "mac", projectId: "p1" },
        { environmentId: "server", projectId: "p9" },
      ],
    },
    {
      projectKey: "old",
      archived: true,
      memberProjectRefs: [{ environmentId: "mac", projectId: "p2" }],
    },
  ];
  const keyFor = (environmentId: string, projectId: string | null) =>
    sidebarProjectScopeKeyFor({ environmentId, projectId }, groups);

  it("finds the group that holds the project on any machine", () => {
    expect(keyFor("mac", "p1")).toBe("app");
    expect(keyFor("server", "p9")).toBe("app");
  });

  it("returns null for an archived, unknown, project-less or missing thread", () => {
    expect(keyFor("mac", "p2")).toBe(null);
    expect(keyFor("server", "p1")).toBe(null);
    expect(keyFor("mac", null)).toBe(null);
    expect(sidebarProjectScopeKeyFor(null, groups)).toBe(null);
  });
});
