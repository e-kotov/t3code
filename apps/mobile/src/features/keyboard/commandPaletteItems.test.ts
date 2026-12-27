import { describe, expect, it } from "vite-plus/test";

import { filterCommandPaletteItems, type CommandPaletteItem } from "./commandPaletteItems";

const NOW = Date.UTC(2026, 9, 23);

function item(
  key: string,
  title: string,
  kind: CommandPaletteItem["kind"],
  searchTerms: string[] = [],
): CommandPaletteItem {
  return {
    key,
    title,
    kind,
    searchTerms,
    ...(kind === "thread" ? { threadSearch: { title, activityAt: NOW } } : {}),
    run: () => {},
  };
}

const items = [
  item("new", "New thread in…", "action", ["project", "create"]),
  item("settings", "Open settings", "action", ["preferences"]),
  item("project", "Mobile app", "project", ["/workspaces/mobile", "new thread"]),
  item("siva:one", "Keyboard shortcuts", "thread"),
  item("mac:one", "Mobile app layout", "thread"),
];
const keys = (results: ReadonlyArray<{ readonly key: string }>) =>
  results.map((entry) => entry.key);

describe("filterCommandPaletteItems", () => {
  it("ranks like the web palette, whole words first, with every token required", () => {
    // A thread active today outranks a project that matches as well, but not
    // one whose whole name was typed.
    expect(keys(filterCommandPaletteItems(items, "mobile", [], NOW))).toEqual([
      "mac:one",
      "project",
    ]);
    expect(keys(filterCommandPaletteItems(items, " MOBILE app ", [], NOW))).toEqual([
      "project",
      "mac:one",
    ]);
    expect(keys(filterCommandPaletteItems(items, "keyboard short", [], NOW))).toEqual(["siva:one"]);
  });

  it("ranks a title phrase above message-only matches without duplicating it", () => {
    const candidates = [
      item("title", "Fix sidebar now", "thread"),
      item("messages", "Other notes", "thread"),
      item("reversed", "Sidebar fix now", "thread"),
    ];
    const result = filterCommandPaletteItems(
      candidates,
      "fix sidebar",
      ["messages", "title", "reversed"],
      NOW,
      new Map([
        ["messages", { quality: 1.25 }],
        ["title", { quality: 1.25 }],
        ["reversed", { quality: 1.25 }],
      ]),
    );
    expect(keys(result)).toEqual(["title", "messages", "reversed"]);
    expect(result.map((entry) => Boolean(entry.fromMessages))).toEqual([false, true, true]);
  });
});
