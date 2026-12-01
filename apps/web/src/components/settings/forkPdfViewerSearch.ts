import { msg } from "gt-react";
import type { SettingsSearchItem } from "./settingsSearch";

export const PDF_VIEWER_SEARCH_ITEMS = [
  {
    id: "fast-pdf-viewer",
    title: msg("Fast PDF viewer"),
    to: "/settings/browser",
    searchTerms: ["pdf document chrome chromium native built-in default viewer speed slow"],
  },
  {
    id: "default-pdf-app",
    title: msg("PDF app"),
    to: "/settings/browser",
    searchTerms: ["pdf open with app preview skim acrobat reader external default mac"],
  },
] as const satisfies ReadonlyArray<SettingsSearchItem>;
