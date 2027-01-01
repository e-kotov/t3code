import { describe, expect, it } from "vite-plus/test";

import { legacyProviderFieldAllowed } from "./forkMachineIdleProviderFieldPolicy";

describe("legacy provider field visibility", () => {
  it.each([undefined, "claudeAgent", "codex", "antigravity"])(
    "keeps all fields when no machine-level idle policy exists (%s)",
    (driverKind) => {
      for (const key of ["idleCompaction", "command", "apiKey"]) {
        expect(legacyProviderFieldAllowed(false, driverKind, key)).toBe(true);
      }
    },
  );

  it.each([undefined, "claudeAgent", "codex", "antigravity"])(
    "hides only Claude's legacy idleCompaction when a machine-level policy exists (%s)",
    (driverKind) => {
      expect(legacyProviderFieldAllowed(true, driverKind, "idleCompaction")).toBe(
        driverKind !== "claudeAgent",
      );
      for (const key of ["command", "apiKey"]) {
        expect(legacyProviderFieldAllowed(true, driverKind, key)).toBe(true);
      }
    },
  );
});
