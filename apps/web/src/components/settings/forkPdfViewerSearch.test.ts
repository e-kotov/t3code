import { expect, it } from "vite-plus/test";
import { searchSettings } from "./settingsSearch";

it("finds the PDF viewer default by the words a reader would use", () => {
  for (const query of ["pdf", "chrome", "chromium", "fast pdf", "pdf viewer"]) {
    expect(searchSettings(query), query).toContainEqual(
      expect.objectContaining({ id: "fast-pdf-viewer", to: "/settings/browser" }),
    );
  }
});
