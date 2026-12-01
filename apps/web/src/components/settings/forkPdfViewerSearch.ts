import { msg } from "gt-react";
import type { SettingsSearchItem } from "./settingsSearch";

export const PDF_VIEWER_SEARCH_ITEMS = [
  {
    id: "fast-pdf-viewer",
    title: msg("Fast PDF viewer"),
    to: "/settings/browser",
    searchTerms: ["pdf document chrome chromium native built-in default viewer speed slow"],
  },
] as const satisfies ReadonlyArray<SettingsSearchItem>;
