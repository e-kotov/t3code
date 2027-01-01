import type { ModelSelection } from "@t3tools/contracts/modelSelection";
import type { ServerConfig } from "@t3tools/contracts/server";
import { describe, expect, it } from "vite-plus/test";

import { buildModelOptions, groupByProvider } from "./modelOptions.ts";

const makeConfig = (hiddenModels: ReadonlyArray<string>) =>
  ({
    providers: [
      {
        instanceId: "codex",
        driver: "codex",
        displayName: "Codex",
        enabled: true,
        installed: true,
        auth: { status: "authenticated" },
        models: ["a", "b", "c"].map((slug) => ({ slug, name: slug, isCustom: false })),
      },
    ],
    settings: {
      providerInstances: {},
      projectSettingsOverrides: {},
      providerModelPreferences: { codex: { hiddenModels, modelOrder: [] } },
    },
  }) as unknown as ServerConfig;

const select = (model: string) => ({ instanceId: "codex", model }) as ModelSelection;
const keys = (options: ReturnType<typeof buildModelOptions>) => options.map((o) => o.key);

describe("buildModelOptions", () => {
  it("reuses one list across visible selections", () => {
    const config = makeConfig(["c"]);
    const first = buildModelOptions(config, select("a"), null);
    expect(buildModelOptions(config, select("b"), null)).toBe(first);
    expect(keys(first)).toEqual(["codex:a", "codex:b"]);
  });

  it("keeps a selected hidden model listed", () => {
    const config = makeConfig(["c"]);
    buildModelOptions(config, select("a"), null);
    const options = buildModelOptions(config, select("c"), null);
    expect(keys(options)).toEqual(["codex:a", "codex:b", "codex:c"]);
    expect(options.map((option) => option.isHidden)).toEqual([false, false, true]);
    expect(keys(buildModelOptions(config, select("b"), null))).toEqual(["codex:a", "codex:b"]);
  });

  it("keeps same-driver account badges distinct without changing model keys or saved order", () => {
    const base = makeConfig([]);
    const first = base.providers[0]!;
    const config = {
      ...base,
      providers: [
        {
          ...first,
          instanceId: "codexAlice",
          displayName: "Work Team Alice",
          accentColor: "#123456",
        },
        { ...first, instanceId: "codexBob", displayName: "Work Team Bob" },
      ],
      settings: {
        ...base.settings,
        providerInstances: {
          codexAlice: { driver: "codex", enabled: true },
          codexBob: { driver: "codex", enabled: true },
        },
        providerModelPreferences: {
          codexAlice: { hiddenModels: ["c"], modelOrder: ["c", "b", "a"] },
          codexBob: { hiddenModels: ["c"], modelOrder: ["b", "a"] },
        },
      },
    } as unknown as ServerConfig;
    const current = { instanceId: "codexAlice", model: "c" } as ModelSelection;
    const options = buildModelOptions(config, current, null);
    expect(keys(options)).toEqual([
      "codexAlice:c",
      "codexAlice:b",
      "codexAlice:a",
      "codexBob:b",
      "codexBob:a",
    ]);
    const groups = groupByProvider(options);
    expect(groups.map((group) => group.providerBadge?.initials)).toEqual(["AL", "BO"]);
    expect(groups.map((group) => group.providerBadge?.showBadge)).toEqual([true, true]);
    expect(groups[0]?.providerBadge?.accentColor).toBe("#123456");
    expect(groups[1]?.providerBadge?.accentColor).toBeUndefined();
  });

  it("preserves official ACP provider icon URLs on options and groups", () => {
    const iconUrl = "https://cdn.agentclientprotocol.com/registry/v1/latest/devin.svg";
    const config = {
      providers: [
        {
          instanceId: "acpRegistry_devin",
          driver: "acpRegistry",
          displayName: "Devin",
          iconUrl,
          enabled: true,
          installed: true,
          auth: { status: "authenticated" },
          models: [{ slug: "swe-2-flash", name: "SWE-2 Flash", isCustom: false }],
        },
        {
          instanceId: "codex",
          driver: "codex",
          displayName: "Codex",
          enabled: true,
          installed: true,
          auth: { status: "authenticated" },
          models: [{ slug: "gpt", name: "GPT", isCustom: false }],
        },
      ],
      settings: {
        providerInstances: {
          acpRegistry_devin: { enabled: true, driver: "acpRegistry" },
        },
        projectSettingsOverrides: {},
        providerModelPreferences: {},
      },
    } as unknown as ServerConfig;

    const options = buildModelOptions(config, null, null);
    expect(options.map((o) => [o.providerKey, o.providerIconUrl])).toEqual([
      ["acpRegistry_devin", iconUrl],
      ["codex", null],
    ]);

    const groups = groupByProvider(options);
    expect(groups.map((g) => [g.providerKey, g.providerIconUrl])).toEqual([
      ["acpRegistry_devin", iconUrl],
      ["codex", null],
    ]);
  });
});
