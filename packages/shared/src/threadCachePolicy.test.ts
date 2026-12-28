import { expect, it } from "vite-plus/test";
import { MessageId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import {
  DEFAULT_SERVER_SETTINGS,
  resolveIdleCompaction,
  ServerSettings,
  ServerSettingsPatch,
} from "@t3tools/contracts/settings";
import * as Schema from "effect/Schema";
import { applyServerSettingsPatch } from "./serverSettings.ts";
import {
  cacheWarmingEnabled,
  cannotCopyOrchestratorIdleSetting,
  effectiveLegacyIdleSettings,
  legacyCacheWarmingMigration,
  cachePolicyChoices,
  cachePolicyDriver,
  copyIdleThreadSettingsPatch,
  idleThreadModePatch,
  idleThreadState,
  isStaleIdleCutoffEdit,
  orchestratorIdleModePatch,
  resolveThreadIdleCompaction,
  sameIdleThreadSettings,
  shouldCopyIdleThreadSettings,
  showIdleCompactionPlaceholder,
  threadCachePolicy,
} from "./threadCachePolicy.ts";

const decodeSettings = Schema.decodeSync(ServerSettings);
const encodeSettings = Schema.encodeSync(ServerSettings);
const decodePatch = Schema.decodeUnknownSync(ServerSettingsPatch);

const id = ThreadId.make("first");
const other = ThreadId.make("other");
const instanceId = ProviderInstanceId.make("claudeAgent");

it("decodes old settings, preserves warming opt-ins and leaves previously off threads inheriting defaults", () => {
  const settings = decodeSettings({
    cacheWarmingSessions: { [id]: true, [other]: false },
  });
  expect(settings.threadCachePolicies).toEqual({});
  expect(threadCachePolicy(settings, id)).toBe("warm");
  expect(threadCachePolicy(settings, other)).toBe("default");
  expect(threadCachePolicy(DEFAULT_SERVER_SETTINGS, id)).toBe("default");
});

it.each(["onReturn", "beforeCacheExpires", "off"] as const)(
  "applies each thread policy over global %s without changing the environment",
  (global) => {
    const base = applyServerSettingsPatch(DEFAULT_SERVER_SETTINGS, { idleCompaction: global });
    for (const [policy, expected] of [
      ["default", global],
      ["warm", "off"],
      ["compact", "beforeCacheExpires"],
      ["off", "off"],
    ] as const) {
      const settings = applyServerSettingsPatch(base, { threadCachePolicies: { [id]: policy } });
      expect(resolveThreadIdleCompaction(settings, id, instanceId)).toBe(expected);
      expect(resolveThreadIdleCompaction(settings, other, instanceId)).toBe(global);
      expect(settings.idleCompaction).toBe(global);
    }
  },
);

it("inherits Claude instance overrides and restores them after clearing a thread override", () => {
  const base = decodeSettings({
    idleCompaction: "off",
    providerInstances: {
      [instanceId]: { driver: "claudeAgent", config: { idleCompaction: "beforeCacheExpires" } },
    },
  });
  expect(resolveThreadIdleCompaction(base, id, instanceId)).toBe("beforeCacheExpires");
  const off = applyServerSettingsPatch(base, {
    threadCachePolicies: { [id]: "off", [other]: "compact" },
  });
  expect(resolveThreadIdleCompaction(off, id, instanceId)).toBe("off");
  const reset = applyServerSettingsPatch(off, { threadCachePolicies: { [id]: null } });
  expect(resolveThreadIdleCompaction(reset, id, instanceId)).toBe("beforeCacheExpires");
  expect(threadCachePolicy(reset, other)).toBe("compact");
});

it("keeps legacy clients and bulk switches coherent with the new choices, with explicit policy taking precedence", () => {
  let settings = applyServerSettingsPatch(DEFAULT_SERVER_SETTINGS, {
    threadCachePolicies: { [id]: "warm", [other]: "off" },
  });
  expect(settings.cacheWarmingSessions[id]).toBe(true);
  settings = applyServerSettingsPatch(settings, { cacheWarmingSessions: { [id]: false } });
  expect(threadCachePolicy(settings, id)).toBe("default");
  expect(threadCachePolicy(settings, other)).toBe("off");
  settings = applyServerSettingsPatch(settings, {
    cacheWarmingSessions: { [id]: true },
    threadCachePolicies: { [id]: "compact" },
  });
  expect(threadCachePolicy(settings, id)).toBe("compact");
  expect(settings.cacheWarmingSessions[id]).toBe(false);
  settings = applyServerSettingsPatch(settings, { threadCachePolicies: { [id]: "default" } });
  expect(threadCachePolicy(settings, id)).toBe("default");
  expect(settings.threadCachePolicies[id]).toBeUndefined();
});

it("rejects unknown policies and does not offer Claude compaction to Codex", () => {
  expect(() => decodePatch({ threadCachePolicies: { [id]: "always" } })).toThrow();
  expect(cachePolicyChoices("codex").map((choice) => choice.value)).toEqual([
    "default",
    "warm",
    "off",
  ]);
  expect(cachePolicyChoices("claudeAgent").map((choice) => choice.value)).toEqual([
    "default",
    "warm",
    "compact",
    "off",
  ]);
  expect(cachePolicyDriver(DEFAULT_SERVER_SETTINGS, instanceId)).toBe("claudeAgent");
});

it("migrates a legacy master pause once without discarding a new explicit warm policy", () => {
  const current = {
    ...DEFAULT_SERVER_SETTINGS,
    cacheWarmingInitialized: false,
    cacheWarmingEnabled: false,
    cacheWarmingSessions: { [id]: true, [other]: true },
    threadCachePolicies: { [id]: "warm" as const },
  };
  const migration = legacyCacheWarmingMigration(current);
  expect(migration).not.toBeNull();
  const next = applyServerSettingsPatch(current, migration!);
  expect(threadCachePolicy(next, id)).toBe("warm");
  expect(threadCachePolicy(next, other)).toBe("default");
  expect(legacyCacheWarmingMigration(next)).toBeNull();
});

it("only shows a machine idle compaction placeholder while it can still produce a result", () => {
  const skipped = MessageId.make("idle-compact:machine:thread:run");
  expect(showIdleCompactionPlaceholder(skipped, true)).toBe(true);
  expect(showIdleCompactionPlaceholder(skipped, false)).toBe(false);
  expect(showIdleCompactionPlaceholder(MessageId.make("manual-compact"), false)).toBe(true);
});

it("projects legacy idle controls as off after adoption and preserves stored preferences", () => {
  const preferences = decodeSettings({
    idleCompaction: "onReturn",
    cacheWarmingSessions: { [id]: true },
    neonCacheWarmAfterMinutes: 45,
    providerInstances: {
      [instanceId]: { driver: "claudeAgent", config: { idleCompaction: "beforeCacheExpires" } },
    },
  });
  expect(effectiveLegacyIdleSettings(preferences)).toBe(preferences);
  const adopted = applyServerSettingsPatch(preferences, { machineIdlePolicy: { mode: "warm" } });
  const effective = effectiveLegacyIdleSettings(adopted);
  expect(resolveIdleCompaction(effective, instanceId)).toBe("off");
  expect(effective.cacheWarmingSessions).toEqual({});
  expect(effective.machineIdlePolicy?.antigravity.idleMinutes).toBe(45);
  expect(resolveIdleCompaction(adopted, instanceId)).toBe("beforeCacheExpires");
  expect(adopted.cacheWarmingSessions[id]).toBe(true);
});

it("reads future idle settings without accepting unknown modes in updates", () => {
  expect(
    decodeSettings({ machineIdlePolicy: { mode: "future" } }).machineIdlePolicy,
  ).toBeUndefined();
  expect(() => decodePatch({ machineIdlePolicy: { mode: "future" } })).toThrow();
});

it("decodes older machine policies and round-trips an optional Orchestrator override", () => {
  const old = decodeSettings({
    machineIdlePolicy: {
      mode: "compact",
      claudeAgent: { idleMinutes: 55, minContextTokens: 200_000 },
      codex: { idleMinutes: 115, minContextTokens: 200_000 },
      antigravity: { idleMinutes: 49, minContextTokens: 275_000 },
    },
  });
  expect(old.machineIdlePolicy?.antigravity).toEqual({
    idleMinutes: 49,
    minContextTokens: 275_000,
  });
  expect(old.machineIdlePolicy?.antigravityOrchestrator).toBeUndefined();
  const custom = applyServerSettingsPatch(
    old,
    decodePatch({
      machineIdlePolicy: { antigravityOrchestrator: { idleMinutes: 30 } },
    }),
  );
  const saved = decodeSettings(encodeSettings(custom));
  expect(saved.machineIdlePolicy?.antigravityOrchestrator).toEqual({
    idleMinutes: 30,
    minContextTokens: 275_000,
  });
  const capabilities = { machineIdlePolicy: true, modelAwareIdlePolicy: true };
  const source = { settings: old, capabilities };
  const target = { settings: saved, capabilities };
  expect(sameIdleThreadSettings(source, target)).toBe(false);
  expect(
    applyServerSettingsPatch(saved, copyIdleThreadSettingsPatch(source, target)!).machineIdlePolicy,
  ).toEqual(old.machineIdlePolicy);
});

it("distinguishes stale number edits from explicit Custom mode and bulk copy", () => {
  const base = applyServerSettingsPatch(DEFAULT_SERVER_SETTINGS, {
    machineIdlePolicy: { mode: "compact" },
  });
  const off = applyServerSettingsPatch(base, orchestratorIdleModePatch("off"));
  const custom = applyServerSettingsPatch(off, orchestratorIdleModePatch("custom"));
  const idleMinutes = 45;
  const minContextTokens = 300_000;
  for (const edit of [{ idleMinutes }, { minContextTokens }, { idleMinutes, minContextTokens }]) {
    const patch = decodePatch({ machineIdlePolicy: { antigravityOrchestrator: edit } });
    expect(isStaleIdleCutoffEdit(off, patch)).toBe(true);
    expect(isStaleIdleCutoffEdit(base, patch)).toBe(true);
    expect(isStaleIdleCutoffEdit(custom, patch)).toBe(false);
  }
  expect(isStaleIdleCutoffEdit(off, decodePatch(orchestratorIdleModePatch("custom")))).toBe(false);
  const capabilities = { machineIdlePolicy: true, modelAwareIdlePolicy: true };
  const patch = copyIdleThreadSettingsPatch(
    { settings: custom, capabilities },
    { settings: off, capabilities },
  );
  expect(isStaleIdleCutoffEdit(off, decodePatch(patch))).toBe(false);
});

it.each(["claudeAgent", "codex", "antigravity"] as const)(
  "rejects a stale %s cutoff after disabling or removing the machine policy",
  (driver) => {
    const active = applyServerSettingsPatch(DEFAULT_SERVER_SETTINGS, {
      machineIdlePolicy: { mode: "compact" },
    });
    const edit = { machineIdlePolicy: { [driver]: { idleMinutes: 40 } } };
    for (const machineIdlePolicy of [{ mode: "off" } as const, null]) {
      const stopped = applyServerSettingsPatch(active, { machineIdlePolicy });
      expect(isStaleIdleCutoffEdit(stopped, edit)).toBe(true);
    }
    expect(isStaleIdleCutoffEdit(active, edit)).toBe(false);
  },
);

it.each(["off", { idleMinutes: 45, minContextTokens: 350_000 }] as const)(
  "never partially copies an unsupported Orchestrator %s setting",
  (antigravityOrchestrator) => {
    const base = applyServerSettingsPatch(DEFAULT_SERVER_SETTINGS, {
      machineIdlePolicy: { mode: "compact" },
    });
    const settings = applyServerSettingsPatch(base, {
      machineIdlePolicy: { antigravityOrchestrator },
    });
    const source = {
      settings,
      capabilities: { machineIdlePolicy: true, modelAwareIdlePolicy: true },
    };
    for (const capabilities of [{}, undefined, { machineIdlePolicy: true }]) {
      const target = { settings: DEFAULT_SERVER_SETTINGS, capabilities };
      expect(cannotCopyOrchestratorIdleSetting(source, target)).toBe(true);
      expect(sameIdleThreadSettings(source, target)).toBe(false);
      expect(sameIdleThreadSettings(target, source)).toBe(false);
      expect(shouldCopyIdleThreadSettings(source, target)).toBe(false);
      expect(copyIdleThreadSettingsPatch(source, target)).toBeNull();
    }
    const compatible = { settings: base, capabilities: source.capabilities };
    expect(shouldCopyIdleThreadSettings(source, compatible)).toBe(true);
    expect(copyIdleThreadSettingsPatch(source, compatible)?.machineIdlePolicy).toMatchObject({
      antigravityOrchestrator,
    });
  },
);

it("copies older machine settings without erasing a newer machine's Orchestrator Off", () => {
  const source = {
    settings: applyServerSettingsPatch(DEFAULT_SERVER_SETTINGS, {
      machineIdlePolicy: { mode: "compact", antigravity: { idleMinutes: 45 } },
    }),
    capabilities: { machineIdlePolicy: true },
  };
  const target = {
    settings: applyServerSettingsPatch(DEFAULT_SERVER_SETTINGS, {
      machineIdlePolicy: { mode: "compact", antigravityOrchestrator: "off" },
    }),
    capabilities: { machineIdlePolicy: true, modelAwareIdlePolicy: true },
  };
  expect(shouldCopyIdleThreadSettings(source, target)).toBe(true);
  const patch = copyIdleThreadSettingsPatch(source, target)!;
  expect(patch.machineIdlePolicy).not.toHaveProperty("antigravityOrchestrator");
  const settings = applyServerSettingsPatch(target.settings, patch);
  expect(settings.machineIdlePolicy).toMatchObject({
    antigravity: { idleMinutes: 45 },
    antigravityOrchestrator: "off",
  });
  expect(shouldCopyIdleThreadSettings(source, { ...target, settings })).toBe(false);
});

it("exposes a thread’s Off override while deferring older choices to the machine", () => {
  const settings = applyServerSettingsPatch(DEFAULT_SERVER_SETTINGS, {
    machineIdlePolicy: { mode: "compact" },
    threadCachePolicies: { [id]: "off", [other]: "warm" },
  });
  const effective = effectiveLegacyIdleSettings(settings);
  expect(threadCachePolicy(effective, id)).toBe("off");
  expect(threadCachePolicy(effective, other)).toBe("default");
  expect(resolveThreadIdleCompaction(settings, id, instanceId)).toBe("off");
  expect(resolveThreadIdleCompaction(settings, other, instanceId)).toBe("beforeCacheExpires");
});

it("sets every idle mode on current, older and upstream servers", () => {
  const current = { machineIdlePolicy: true, machineIdlePolicyRemoval: true };
  const older = { machineIdlePolicy: true };
  for (const capabilities of [current, older, undefined]) {
    for (const mode of ["beforeCacheExpires", "off", "onReturn"] as const) {
      const machine = { settings: DEFAULT_SERVER_SETTINGS, capabilities };
      const change = idleThreadModePatch(machine, mode);
      // The oldest upstream servers have only an on/off switch, so "off" would save and not apply.
      if (capabilities === undefined && mode === "off") {
        expect(change).toBeNull();
        continue;
      }
      const patch = decodePatch(change);
      // Upstream servers have no machine policy to set.
      if (capabilities === undefined) expect(patch.machineIdlePolicy).toBeUndefined();
      const settings = applyServerSettingsPatch(DEFAULT_SERVER_SETTINGS, patch);
      expect(idleThreadState({ settings, capabilities })).toBe(mode);
    }
  }
});

it("returns a machine to the upstream mode, which only a current server can do", () => {
  const settings = applyServerSettingsPatch(DEFAULT_SERVER_SETTINGS, {
    idleCompaction: "off",
    machineIdlePolicy: { mode: "compact", codex: { idleMinutes: 25 } },
  });
  expect(
    idleThreadModePatch({ settings, capabilities: { machineIdlePolicy: true } }, "onReturn"),
  ).toBeNull();
  const capabilities = { machineIdlePolicy: true, machineIdlePolicyRemoval: true };
  const patch = decodePatch(idleThreadModePatch({ settings, capabilities }, "onReturn"));
  const reset = applyServerSettingsPatch(settings, patch);
  expect(encodeSettings(reset)).not.toHaveProperty("machineIdlePolicy");
  expect(resolveThreadIdleCompaction(reset, id, instanceId)).toBe("onReturn");
  // The numbers wait on the server, through a save and a second removal, for the next mode.
  const stored = applyServerSettingsPatch(decodeSettings(encodeSettings(reset)), patch);
  const again = applyServerSettingsPatch(
    stored,
    decodePatch(idleThreadModePatch({ settings: stored, capabilities }, "beforeCacheExpires")),
  );
  expect(again.machineIdlePolicy).toEqual(settings.machineIdlePolicy);
  expect(encodeSettings(again)).not.toHaveProperty("machineIdleCutoffs");
});

const warmed = ThreadId.make("warmed");
const quiet = ThreadId.make("quiet");
/** Settings from before the machine policy, with per-thread choices the global mode does not show. */
const migrated = (idleCompaction: "off" | "onReturn") =>
  decodeSettings({
    idleCompaction,
    cacheWarmingSessions: { [id]: true },
    threadCachePolicies: { [warmed]: "warm", [other]: "compact", [quiet]: "off" },
  });
const FORK = { machineIdlePolicy: true, machineIdlePolicyRemoval: true };

it("does not resume old thread choices when a machine policy is removed", () => {
  const settings = applyServerSettingsPatch(migrated("onReturn"), {
    machineIdlePolicy: { mode: "off" },
  });
  expect(idleThreadState({ settings, capabilities: FORK })).toBe("off");
  const reset = applyServerSettingsPatch(
    settings,
    decodePatch(idleThreadModePatch({ settings, capabilities: FORK }, "onReturn")),
  );
  expect(idleThreadState({ settings: reset, capabilities: FORK })).toBe("onReturn");
  expect([id, warmed].map((thread) => cacheWarmingEnabled(reset, thread))).toEqual([false, false]);
  expect(resolveThreadIdleCompaction(reset, other, instanceId)).toBe("onReturn");
  expect(threadCachePolicy(reset, quiet)).toBe("off");
});

it.each([
  ["off", "off"],
  ["off", "onReturn"],
  ["onReturn", "onReturn"],
  ["onReturn", "off"],
] as const)("replaces old thread choices under global %s with %s", (global, mode) => {
  // A current fork server, one that cannot remove a policy, and one from before machine policies.
  for (const capabilities of [FORK, { machineIdlePolicy: true }, {}]) {
    const machine = { settings: migrated(global), capabilities };
    const fresh = { settings: DEFAULT_SERVER_SETTINGS, capabilities: FORK };
    const patch = decodePatch(idleThreadModePatch(fresh, mode));
    const source = { ...fresh, settings: applyServerSettingsPatch(fresh.settings, patch) };
    expect(idleThreadState(machine)).toBe("legacy");
    expect(sameIdleThreadSettings(source, machine)).toBe(false);
    const settings = applyServerSettingsPatch(
      machine.settings,
      decodePatch(copyIdleThreadSettingsPatch(source, machine)),
    );
    expect(sameIdleThreadSettings(source, { settings, capabilities })).toBe(true);
    expect([id, warmed].some((thread) => cacheWarmingEnabled(settings, thread))).toBe(false);
    expect(resolveThreadIdleCompaction(settings, other, instanceId)).toBe(mode);
  }
});

it("needs a server that also clears old compaction choices to remove a policy", () => {
  const settings = applyServerSettingsPatch(migrated("off"), {
    machineIdlePolicy: { mode: "off" },
  });
  // The first servers to remove a policy brought those choices back, under another capability.
  const first = { machineIdlePolicy: true, machineIdlePolicyReset: true };
  expect(idleThreadModePatch({ settings, capabilities: first }, "onReturn")).toBeNull();
});

it("keeps a thread's Off that another client saved after this one read the settings", () => {
  const patch = idleThreadModePatch({ settings: migrated("off"), capabilities: FORK }, "onReturn");
  const newer = applyServerSettingsPatch(migrated("off"), {
    threadCachePolicies: { [other]: "off" },
  });
  expect(threadCachePolicy(applyServerSettingsPatch(newer, decodePatch(patch)), other)).toBe("off");
});

it("does not call a machine Never while a Claude account still compacts", () => {
  const settings = decodeSettings({
    idleCompaction: "off",
    providerInstances: {
      [instanceId]: { driver: "claudeAgent", config: { idleCompaction: "beforeCacheExpires" } },
    },
  });
  const machine = { settings, capabilities: FORK };
  expect(idleThreadState(machine)).toBe("legacy");
  const never = applyServerSettingsPatch(
    settings,
    decodePatch(idleThreadModePatch(machine, "off")),
  );
  expect(idleThreadState({ settings: never, capabilities: FORK })).toBe("off");
  expect(resolveThreadIdleCompaction(never, id, instanceId)).toBe("off");
});

it("offers no Never on a server without machine policies while a Claude account still acts", () => {
  const settings = decodeSettings({
    idleCompaction: "off",
    providerInstances: {
      [instanceId]: { driver: "claudeAgent", config: { idleCompaction: "beforeCacheExpires" } },
    },
  });
  const never = {
    settings: applyServerSettingsPatch(DEFAULT_SERVER_SETTINGS, {
      machineIdlePolicy: { mode: "off" },
    }),
    capabilities: FORK,
  };
  for (const capabilities of [{}, undefined]) {
    const machine = { settings, capabilities };
    expect(idleThreadState(machine)).toBe("legacy");
    expect(sameIdleThreadSettings(never, machine)).toBe(false);
    // Saving the global mode again would leave the account compacting.
    expect(copyIdleThreadSettingsPatch(never, machine)).toBeNull();
    for (const mode of ["onReturn", "beforeCacheExpires"] as const) {
      const changed = applyServerSettingsPatch(
        settings,
        decodePatch(idleThreadModePatch(machine, mode)),
      );
      expect(idleThreadState({ settings: changed, capabilities })).toBe(mode);
      expect(idleThreadModePatch({ settings: changed, capabilities }, "off")).toBeNull();
    }
    // An account that follows the machine, or is off itself, does not stand in the way.
    for (const idleCompaction of ["default", "off"]) {
      const quietAccount = decodeSettings({
        idleCompaction: "onReturn",
        providerInstances: {
          [instanceId]: { driver: "claudeAgent", config: { idleCompaction } },
        },
      });
      const patch = decodePatch(
        idleThreadModePatch({ settings: quietAccount, capabilities }, "off"),
      );
      const off = applyServerSettingsPatch(quietAccount, patch);
      expect(idleThreadState({ settings: off, capabilities })).toBe("off");
      expect(resolveThreadIdleCompaction(off, id, instanceId)).toBe("off");
    }
  }
});

it("copies numbers with the mode and tells machines apart by what they do", () => {
  const capabilities = { machineIdlePolicy: true };
  const source = {
    capabilities,
    settings: applyServerSettingsPatch(DEFAULT_SERVER_SETTINGS, {
      machineIdlePolicy: { mode: "compact", claudeAgent: { minContextTokens: 150_000 } },
    }),
  };
  const target = { capabilities, settings: DEFAULT_SERVER_SETTINGS };
  expect(sameIdleThreadSettings(source, target)).toBe(false);
  const settings = applyServerSettingsPatch(
    target.settings,
    decodePatch(copyIdleThreadSettingsPatch(source, target)),
  );
  expect(sameIdleThreadSettings(source, { capabilities, settings })).toBe(true);
  // The older Claude-only setting is not the same as covering every provider.
  const legacy = {
    capabilities,
    settings: applyServerSettingsPatch(DEFAULT_SERVER_SETTINGS, {
      idleCompaction: "beforeCacheExpires",
    }),
  };
  expect(idleThreadState(legacy)).toBe("legacy");
  expect(sameIdleThreadSettings(source, legacy)).toBe(false);
  expect(copyIdleThreadSettingsPatch(legacy, target)).toBeNull();
});
