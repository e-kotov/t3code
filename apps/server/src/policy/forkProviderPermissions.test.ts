import {
  ProviderDriverKind,
  ProviderInstanceId,
  type ProviderInstanceConfig,
} from "@t3tools/contracts/providerInstance";
import { DEFAULT_SERVER_SETTINGS } from "@t3tools/contracts/settings";
import { expect, it } from "vite-plus/test";

import { boundProviderPermissions } from "./forkProviderPermissions.ts";

const claude = ProviderInstanceId.make("claudeAgent");
const pi = ProviderInstanceId.make("pi");
const instance = (driver: string, defaultRuntimeMode: "auto" | "full-access") =>
  ({
    driver: ProviderDriverKind.make(driver),
    defaultRuntimeMode,
  }) satisfies ProviderInstanceConfig;
const settings = {
  ...DEFAULT_SERVER_SETTINGS,
  providerInstances: {
    [claude]: instance("claudeAgent", "auto"),
    [pi]: instance("pi", "full-access"),
  },
};

it("leaves provider defaults alone without a limit", () => {
  expect(boundProviderPermissions(settings, undefined, false)).toBe(settings);
  expect(boundProviderPermissions(settings, "full-access", false)).toBe(settings);
});

it("lowers only the provider defaults above the ceiling", () => {
  const { providerInstances } = boundProviderPermissions(settings, "auto", false);
  expect(providerInstances[claude]?.defaultRuntimeMode).toBe("auto");
  expect(providerInstances[pi]?.defaultRuntimeMode).toBe("auto");
  expect(settings.providerInstances[pi]?.defaultRuntimeMode).toBe("full-access");
});

it("lets a locked environment default replace every provider default", () => {
  const { providerInstances } = boundProviderPermissions(settings, undefined, true);
  expect(providerInstances[claude]).toStrictEqual({ driver: "claudeAgent" });
  expect(providerInstances[pi]).toStrictEqual({ driver: "pi" });
});
