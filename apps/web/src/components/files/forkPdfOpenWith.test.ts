import { describe, expect, it } from "vite-plus/test";

import { choosePdfApp, pdfOpenFailureMessage } from "./forkPdfOpenWith";

const preview = { path: "/System/Applications/Preview.app", name: "Preview", icon: null };
const skim = { path: "/Applications/Skim.app", name: "Skim", icon: null };

describe("choosePdfApp", () => {
  it("takes the reader's app while installed, then the system default, then the first app", () => {
    const apps = { defaultPath: preview.path, apps: [preview, skim] };
    expect(choosePdfApp(apps, skim.path)).toBe(skim);
    expect(choosePdfApp(apps, null)).toBe(preview);
    expect(choosePdfApp(apps, "/Applications/Removed.app")).toBe(preview);
    expect(choosePdfApp({ defaultPath: null, apps: [skim, preview] }, null)).toBe(skim);
    expect(choosePdfApp({ defaultPath: null, apps: [] }, skim.path)).toBeNull();
  });
});

describe("pdfOpenFailureMessage", () => {
  it("shows the desktop app's reason without Electron's wrapper", () => {
    const wrapped = new Error(
      "Error invoking remote method 'desktop:pdf-open-with-open': PdfOpenWithError: The PDF is gone.",
    );
    expect(pdfOpenFailureMessage(wrapped)).toBe("The PDF is gone.");
    expect(pdfOpenFailureMessage(new Error("Reconnect and try again."))).toBe(
      "Reconnect and try again.",
    );
    expect(pdfOpenFailureMessage("not an error")).toBeNull();
  });
});
