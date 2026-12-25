import { ProjectId } from "@t3tools/contracts/baseSchemas";
import {
  ProviderDriverKind,
  ProviderInstanceId,
  type ProviderInstanceConfig,
} from "@t3tools/contracts/providerInstance";
import { DEFAULT_SERVER_SETTINGS, type ServerSettings } from "@t3tools/contracts/settings";
import { describe, expect, it } from "vite-plus/test";

import {
  defaultRuntimeModeFor,
  draftDefaultRuntimeMode,
  providerPermissionChoices,
  withDefaultRuntimeMode,
} from "./forkProviderPermissions.ts";
import { resolveProjectSettings } from "./projectSettings.ts";

const claude = ProviderInstanceId.make("claudeAgent");
const pi = ProviderInstanceId.make("pi");
const plain = ProjectId.make("plain");
const supervised = ProjectId.make("supervised");

const settings: ServerSettings = {
  ...DEFAULT_SERVER_SETTINGS,
  defaultRuntimeMode: "full-access",
  providerInstances: {
    [claude]: { driver: ProviderDriverKind.make("claudeAgent"), defaultRuntimeMode: "auto" },
  },
  projectSettingsOverrides: { [supervised]: { defaultRuntimeMode: "approval-required" } },
};

describe("defaultRuntimeModeFor", () => {
  it("prefers the project, then the provider, then the environment", () => {
    expect(defaultRuntimeModeFor(settings, plain, claude)).toBe("auto");
    expect(defaultRuntimeModeFor(settings, plain, pi)).toBe("full-access");
    expect(defaultRuntimeModeFor(settings, supervised, claude)).toBe("approval-required");
    expect(defaultRuntimeModeFor(settings, null, claude)).toBe("auto");
    expect(defaultRuntimeModeFor(settings, plain, null)).toBe("full-access");
  });

  it("gives the same answer for project-resolved settings", () => {
    for (const project of [plain, supervised]) {
      const resolved = resolveProjectSettings(settings, project).settings;
      expect(defaultRuntimeModeFor(resolved, project, claude)).toBe(
        defaultRuntimeModeFor(settings, project, claude),
      );
    }
  });
});

describe("draftDefaultRuntimeMode", () => {
  const to = (...ids: ReadonlyArray<ProviderInstanceId>) =>
    ids.map((instanceId) => ({ instanceId }));

  it("follows the active provider for one model", () => {
    expect(draftDefaultRuntimeMode(settings, plain, claude, null)).toBe("auto");
    expect(draftDefaultRuntimeMode(settings, plain, pi, null)).toBe("full-access");
  });

  it("uses the narrowest default of the selected models, not the active provider's", () => {
    expect(draftDefaultRuntimeMode(settings, plain, pi, to(pi, claude))).toBe("auto");
    expect(draftDefaultRuntimeMode(settings, plain, claude, to(pi, pi))).toBe("full-access");
    expect(draftDefaultRuntimeMode(settings, plain, claude, [])).toBe("auto");
  });
});

describe("providerPermissionChoices", () => {
  const instance: ProviderInstanceConfig = {
    driver: ProviderDriverKind.make("pi"),
    displayName: "Pi",
  };
  const offer = (over: Partial<Parameters<typeof providerPermissionChoices>[0]> = {}) =>
    providerPermissionChoices({
      instance,
      supportedRuntimeModes: ["approval-required", "full-access"],
      capabilities: { providerPermissions: true },
      managedPolicy: undefined,
      ...over,
    });

  it("is hidden on servers that would drop the choice", () => {
    expect(offer({ capabilities: {} })).toBeNull();
    expect(offer({ capabilities: undefined })).toBeNull();
  });

  it("offers what the provider supports, and keeps a stored mode it no longer does", () => {
    expect(offer()).toEqual({
      selected: null,
      locked: false,
      modes: ["approval-required", "full-access"],
    });
    expect(offer({ instance: withDefaultRuntimeMode(instance, "auto") })?.modes).toEqual([
      "approval-required",
      "auto",
      "full-access",
    ]);
    expect(offer({ supportedRuntimeModes: undefined })?.modes).toHaveLength(4);
  });

  it("removes the choice without touching the rest of the instance", () => {
    const chosen = withDefaultRuntimeMode(instance, "full-access");
    expect(chosen).toEqual({ ...instance, defaultRuntimeMode: "full-access" });
    expect(withDefaultRuntimeMode(chosen, null)).toStrictEqual(instance);
  });
});
