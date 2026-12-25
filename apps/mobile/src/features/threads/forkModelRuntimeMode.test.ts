import { expect, it } from "vite-plus/test";

import { runtimeModeToStoreForModel } from "./forkModelRuntimeMode";

const PI_MODES = ["approval-required", "auto-accept-edits", "full-access"] as const;

it("stores nothing for a default, so the new provider's own default applies", () => {
  expect(
    runtimeModeToStoreForModel({
      runtimeMode: "auto",
      followsModel: true,
      supportedRuntimeModes: PI_MODES,
    }),
  ).toBeNull();
});

it("moves a picked mode the new provider lacks to one it has", () => {
  const pick = { followsModel: false, supportedRuntimeModes: PI_MODES };
  expect(runtimeModeToStoreForModel({ ...pick, runtimeMode: "auto" })).toBe("approval-required");
  expect(runtimeModeToStoreForModel({ ...pick, runtimeMode: "full-access" })).toBeNull();
});
