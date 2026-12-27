import { describe, expect, it } from "@effect/vitest";

import { filterCommandPaletteItems, type CommandPaletteItem } from "./commandPaletteItems.ts";
import {
  dispatchHardwareKeyboardCommand,
  nextEnvironmentId,
  registerHardwareKeyboardCommand,
} from "./hardwareKeyboardCommands.logic.ts";
import { pickTriageEnvironment } from "@t3tools/client-runtime/state/triage-target";

describe("commandPaletteItems & hardwareKeyboardCommands & triageTarget", () => {
  const noop = () => {};
  const items: CommandPaletteItem[] = [
    { key: "settings", kind: "action", title: "Open settings", searchTerms: ["prefs"], run: noop },
    { key: "project:1", kind: "project", title: "t3code", searchTerms: ["/repo"], run: noop },
    { key: "thread:1", kind: "thread", title: "Fix voice input", searchTerms: [], run: noop },
  ];

  it("filters actions-only with > prefix and hides projects on empty query", () => {
    expect(filterCommandPaletteItems(items, "", []).map((item) => item.key)).toEqual([
      "settings",
      "thread:1",
    ]);
    expect(filterCommandPaletteItems(items, ">set", []).map((item) => item.key)).toEqual([
      "settings",
    ]);
    expect(filterCommandPaletteItems(items, "t3code", []).map((item) => item.key)).toEqual([
      "project:1",
    ]);
  });

  it("cycles hosts and picks triage environments", () => {
    const envs = [{ environmentId: "a" }, { environmentId: "b" }];
    expect(nextEnvironmentId(envs, "a")).toBe("b");
    expect(nextEnvironmentId(envs, "b")).toBe("a");
    expect(nextEnvironmentId([{ environmentId: "a" }], "a")).toBeNull();

    expect(
      pickTriageEnvironment({
        onScreen: null,
        connected: ["env-1", "env-2"],
        supportsTriage: (id) => id === "env-2",
      }),
    ).toBe("env-2");
    expect(
      pickTriageEnvironment({
        onScreen: "env-1",
        connected: ["env-1", "env-2"],
        supportsTriage: () => true,
      }),
    ).toBe("env-1");

    const seen: string[] = [];
    const unregister = registerHardwareKeyboardCommand(["cycleHost"], (cmd) => {
      seen.push(cmd);
      return true;
    });
    expect(dispatchHardwareKeyboardCommand("cycleHost")).toBe(true);
    expect(seen).toEqual(["cycleHost"]);
    unregister();
    expect(dispatchHardwareKeyboardCommand("cycleHost")).toBe(false);
  });

  it("ranks a title phrase above message-only matches without duplicating it", () => {
    const now = Date.UTC(2026, 9, 23);
    const candidate = (key: string, title: string): CommandPaletteItem => ({
      key,
      title,
      kind: "thread",
      searchTerms: [],
      run: noop,
      threadSearch: { title, activityAt: now },
    });
    const candidates = [
      candidate("title", "Fix sidebar now"),
      candidate("messages", "Other notes"),
      candidate("reversed", "Sidebar fix now"),
    ];
    const result = filterCommandPaletteItems(
      candidates,
      "fix sidebar",
      ["messages", "title", "reversed"],
      now,
      new Map([
        ["messages", { quality: 1.25 }],
        ["title", { quality: 1.25 }],
        ["reversed", { quality: 1.25 }],
      ]),
    );
    expect(result.map((entry) => entry.key)).toEqual(["title", "messages", "reversed"]);
    expect(result.map((entry) => Boolean(entry.fromMessages))).toEqual([false, true, true]);
  });
});
