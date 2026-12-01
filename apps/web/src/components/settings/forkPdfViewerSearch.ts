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
  {
    id: "pdf-copies",
    title: msg("PDF copies"),
    to: "/settings/browser",
    searchTerms: ["pdf copy copies remote annotations notes highlights finder folder delete"],
  },
] as const satisfies ReadonlyArray<SettingsSearchItem>;
