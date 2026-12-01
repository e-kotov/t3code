import { expect, it } from "vite-plus/test";
import { searchSettings } from "./settingsSearch";

it("finds the PDF viewer default by the words a reader would use", () => {
  for (const query of ["pdf", "chrome", "chromium", "fast pdf", "pdf viewer"]) {
    expect(searchSettings(query), query).toContainEqual(
      expect.objectContaining({ id: "fast-pdf-viewer", to: "/settings/browser" }),
    );
  }
});

it("finds the PDF app choice by app names and wording", () => {
  for (const query of ["pdf app", "skim", "open with", "preview"]) {
    expect(searchSettings(query), query).toContainEqual(
      expect.objectContaining({ id: "default-pdf-app", to: "/settings/browser" }),
    );
  }
});

it("finds where remote PDF copies are kept", () => {
  for (const query of ["pdf copies", "annotations", "highlights"]) {
    expect(searchSettings(query), query).toContainEqual(
      expect.objectContaining({ id: "pdf-copies", to: "/settings/browser" }),
    );
  }
});
