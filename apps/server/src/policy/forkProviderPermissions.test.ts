import {
  ProviderDriverKind,
  ProviderInstanceId,
  type ProviderInstanceConfig,
} from "@t3tools/contracts/providerInstance";
import { DEFAULT_SERVER_SETTINGS } from "@t3tools/contracts/settings";
import { expect, it } from "vite-plus/test";

import { boundProviderPermissions } from "./forkProviderPermissions.ts";
import { makeManagedSettings } from "./managedSettings.ts";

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

/** Renames Pi the way a client does: the whole provider it was shown, with one field changed. */
function renameUnder(...policy: Parameters<typeof makeManagedSettings>) {
  const managed = makeManagedSettings(...policy);
  if (managed._tag === "Invalid") throw new Error(managed.reason);
  const shown = managed.settings.applyLocks(settings).providerInstances;
  const providerInstances = { ...shown, [pi]: { ...shown[pi]!, displayName: "Renamed" } };
  const patch = { providerInstances };
  const written = managed.settings.vetWrite(settings, { ...settings, ...patch }, patch);
  if (written._tag === "Locked") throw new Error(written.path);
  return { shown: shown[pi], stored: written.settings.providerInstances[pi] };
}

it("keeps the stored default when a provider is edited under a ceiling", () => {
  const { shown, stored } = renameUnder({}, "auto");
  expect(shown?.defaultRuntimeMode).toBe("auto");
  expect(stored).toMatchObject({ displayName: "Renamed", defaultRuntimeMode: "full-access" });
});

it("keeps the stored default when a provider is edited under a locked default", () => {
  const { shown, stored } = renameUnder({ defaultRuntimeMode: { value: "auto", locked: true } });
  expect(shown?.defaultRuntimeMode).toBeUndefined();
  expect(stored).toMatchObject({ displayName: "Renamed", defaultRuntimeMode: "full-access" });
});

it("stores a narrower default the user chooses under a ceiling", () => {
  const managed = makeManagedSettings({}, "auto");
  if (managed._tag === "Invalid") throw new Error(managed.reason);
  const patch = {
    providerInstances: {
      ...settings.providerInstances,
      [pi]: {
        ...settings.providerInstances[pi]!,
        defaultRuntimeMode: "approval-required" as const,
      },
    },
  };
  expect(managed.settings.vetWrite(settings, { ...settings, ...patch }, patch)).toMatchObject({
    settings: { providerInstances: { [pi]: { defaultRuntimeMode: "approval-required" } } },
  });
});

it("accepts the whole provider map back when the policy also locks a provider", () => {
  const managed = makeManagedSettings({
    defaultRuntimeMode: { value: "auto", locked: true },
    "providerInstances.pi": { value: { driver: "pi", displayName: "Company Pi" }, locked: true },
  });
  if (managed._tag === "Invalid") throw new Error(managed.reason);
  const added = ProviderInstanceId.make("codex_second");
  const patch = {
    providerInstances: {
      ...managed.settings.applyLocks(settings).providerInstances,
      [added]: { driver: ProviderDriverKind.make("codex") },
    },
  };
  expect(managed.settings.vetWrite(settings, { ...settings, ...patch }, patch)).toMatchObject({
    _tag: "Allowed",
    settings: {
      providerInstances: {
        [added]: { driver: "codex" },
        [pi]: { defaultRuntimeMode: "full-access" },
        [claude]: { defaultRuntimeMode: "auto" },
      },
    },
  });
});
