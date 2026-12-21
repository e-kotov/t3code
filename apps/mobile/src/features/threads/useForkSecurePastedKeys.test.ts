import { describe, expect, it } from "vite-plus/test";

import {
  approveOrdinaryPaste,
  safePrivatePasteAlias,
  securePasteStillCurrent,
} from "./forkSecurePasteLogic";

describe("private mobile paste consent", () => {
  const capture = {
    pending: true,
    ownsDraft: true,
    sameOwner: true,
    samePage: true,
    capturedReset: 1,
    currentReset: 1,
    previous: "original draft",
    current: "original draft",
  };

  it("only accepts consent while the live composer still owns the original paste", () => {
    expect(securePasteStillCurrent(capture)).toBe(true);
    for (const change of [
      { pending: false },
      { ownsDraft: false },
      { sameOwner: false },
      { samePage: false },
      { currentReset: 2 },
      { current: "changed draft" },
    ]) {
      expect(securePasteStillCurrent({ ...capture, ...change })).toBe(false);
    }
  });

  it("never invokes the raw writer for stale consent; valid consent closes before writing", () => {
    const phases: string[] = [];
    approveOrdinaryPaste(
      () => false,
      () => phases.push("close"),
      () => phases.push("raw write"),
    );
    expect(phases).toEqual(["close"]);
    phases.length = 0;
    approveOrdinaryPaste(
      () => true,
      () => phases.push("close"),
      () => phases.push("raw write"),
    );
    expect(phases).toEqual(["close", "raw write"]);
  });

  it("hides aliases which contain a detected credential, regardless of case", () => {
    expect(safePrivatePasteAlias("PROVIDER_KEY", ["synthetic123"], () => true)).toBe(
      "PROVIDER_KEY",
    );
    expect(safePrivatePasteAlias("TAG_SYNTHETIC123", ["synthetic123"], () => true)).toBe("API_KEY");
  });

  it("hides aliases that cannot be used as secret reference names", () => {
    expect(safePrivatePasteAlias("Not a valid name", [], () => false)).toBe("API_KEY");
    expect(safePrivatePasteAlias("A".repeat(65), [], () => false)).toBe("API_KEY");
  });
});
