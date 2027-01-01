import { msg } from "gt-react";
import type { SettingsSearchItem } from "./settingsSearch";

export const DEVICE_COMMANDS_SEARCH_ITEM = {
  id: "device-commands",
  title: msg("Device commands"),
  to: "/settings/commands",
  desktopOnly: true,
  searchTerms: ["shell", "local", "Termux", "command palette"],
} as const satisfies SettingsSearchItem;

export const EDITORS_SEARCH_ITEM = {
  id: "editors",
  title: msg("Editors"),
  to: "/settings/browser",
  targetId: "editors",
  searchTerms: [
    "open in default preferred custom command executable arguments remote ssh URL template Positron Gram VS Code Zed show hide detect",
  ],
} as const satisfies SettingsSearchItem;

export const TYPING_WITH_SELECTION_SEARCH_ITEM = {
  id: "typing-with-selection",
  title: msg("Typing with text selected"),
  to: "/settings/appearance",
  searchTerms: ["cite citation paste dictation composer"],
} as const satisfies SettingsSearchItem;

export const THREAD_GROUP_TINT_SEARCH_ITEM = {
  id: "thread-group-tint",
  title: msg("Group color background"),
  to: "/settings/labs",
  searchTerms: [msg("beta thread group tint colour background highlight sidebar")],
} as const satisfies SettingsSearchItem;

export const REMOTE_THREAD_LIVE_UPDATES_SEARCH_ITEM = {
  id: "remote-thread-live-updates",
  title: msg("Live updates from remote threads"),
  to: "/settings/labs",
  desktopOnly: true,
  searchTerms: [msg("remote background messages running threads network data")],
} as const satisfies SettingsSearchItem;

export const BROWSER_PROXY_SEARCH_ITEM = {
  id: "browser-proxy",
  title: msg("Browser proxy"),
  to: "/settings/browser",
  searchTerms: ["network SOCKS5 HTTP HTTPS tunnel direct proxy toggle"],
} as const satisfies SettingsSearchItem;
