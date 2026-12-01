import { describe, expect, it } from "vite-plus/test";

import { parseDiscoveredApps } from "./pdfApps.ts";

const HOME = "/Users/reader";

describe("parseDiscoveredApps", () => {
  it("puts the default first, sorts the rest and drops apps outside the app folders", () => {
    const output = JSON.stringify({
      defaultPath: "/System/Applications/Preview.app",
      apps: [
        "/Applications/Skim.app",
        "/System/Applications/Preview.app",
        "/Applications/Adobe Acrobat DC/Adobe Acrobat.app",
        "/System/Volumes/Preboot/Cryptexes/App/System/Applications/Safari.app",
        `${HOME}/Applications/Highlights.app`,
        `${HOME}/Library/Caches/ms-playwright/chromium/Google Chrome for Testing.app`,
        `${HOME}/.betterwright/chromium/BetterChromium.app`,
        "/Volumes/Installer/Skim.app",
      ],
    });
    expect(parseDiscoveredApps(output, HOME)).toEqual({
      defaultPath: "/System/Applications/Preview.app",
      apps: [
        { path: "/System/Applications/Preview.app", name: "Preview" },
        { path: "/Applications/Adobe Acrobat DC/Adobe Acrobat.app", name: "Adobe Acrobat" },
        { path: `${HOME}/Applications/Highlights.app`, name: "Highlights" },
        {
          path: "/System/Volumes/Preboot/Cryptexes/App/System/Applications/Safari.app",
          name: "Safari",
        },
        { path: "/Applications/Skim.app", name: "Skim" },
      ],
    });
  });

  it("keeps one entry per app name and lists the default wherever it lives", () => {
    const output = JSON.stringify({
      defaultPath: `${HOME}/Downloads/Reader.app`,
      apps: [
        `${HOME}/Downloads/Reader.app`,
        "/Applications/Skim.app",
        `${HOME}/Applications/Skim.app`,
      ],
    });
    expect(parseDiscoveredApps(output, HOME)).toEqual({
      defaultPath: `${HOME}/Downloads/Reader.app`,
      apps: [
        { path: `${HOME}/Downloads/Reader.app`, name: "Reader" },
        { path: "/Applications/Skim.app", name: "Skim" },
      ],
    });
  });

  it("tolerates an answer without apps", () => {
    expect(parseDiscoveredApps('{"defaultPath":null,"apps":[]}', HOME)).toEqual({
      defaultPath: null,
      apps: [],
    });
    expect(parseDiscoveredApps("null", HOME)).toEqual({ defaultPath: null, apps: [] });
  });
});
