import { describe, expect, it } from "@effect/vitest";

import { DEFAULT_SERVER_SETTINGS } from "@t3tools/contracts/settings";
import { applyServerSettingsPatch } from "@t3tools/shared/serverSettings";
import { idleThreadModePatch, idleThreadState } from "@t3tools/shared/threadCachePolicy";

import { IDLE_MINUTES_MAX, NITRO_IDLE_MODES, parseIdleNumber } from "./forkMachineIdle.ts";

describe("parseIdleNumber", () => {
  it("accepts whole numbers within range and rejects the rest", () => {
    expect(parseIdleNumber(" 55 ", IDLE_MINUTES_MAX)).toBe(55);
    expect(parseIdleNumber("720", IDLE_MINUTES_MAX)).toBe(720);
    expect(parseIdleNumber("721", IDLE_MINUTES_MAX)).toBeNull();
    expect(parseIdleNumber("0", IDLE_MINUTES_MAX)).toBeNull();
    expect(parseIdleNumber("1.5", IDLE_MINUTES_MAX)).toBeNull();
    expect(parseIdleNumber("-3", IDLE_MINUTES_MAX)).toBeNull();
    expect(parseIdleNumber("", IDLE_MINUTES_MAX)).toBeNull();
  });
});

describe("Nitro machine idle choices", () => {
  it("does not offer legacy keep warm and uses the same mode patches as React Native and web", () => {
    const settings = applyServerSettingsPatch(DEFAULT_SERVER_SETTINGS, {
      machineIdlePolicy: { mode: "warm" },
    });
    const capabilities = { machineIdlePolicy: true, machineIdlePolicyRemoval: true };
    const machine = { settings, capabilities };
    expect(idleThreadState(machine)).toBe("warm");
    expect(NITRO_IDLE_MODES).toEqual(["onReturn", "beforeCacheExpires", "off"]);
    for (const mode of NITRO_IDLE_MODES) {
      const patch = idleThreadModePatch(machine, mode);
      expect(patch).not.toBeNull();
      expect(
        idleThreadState({ settings: applyServerSettingsPatch(settings, patch!), capabilities }),
      ).toBe(mode);
    }
    expect(
      idleThreadModePatch({ settings, capabilities: { machineIdlePolicy: true } }, "onReturn"),
    ).toBeNull();
  });
});
