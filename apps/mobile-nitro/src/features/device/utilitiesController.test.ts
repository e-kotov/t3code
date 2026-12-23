import { describe, expect, it } from "@effect/vitest";

import {
  makeUtilitiesController,
  utilitiesView,
  type UtilitiesNative,
} from "./utilitiesController.ts";

const NOW = 1_000_000;

function service(id: string, extra: object = {}) {
  return {
    id,
    name: id,
    target: "phone",
    enabled: true,
    check: "true",
    intervalSeconds: 60,
    staleAfterSeconds: 120,
    timeoutSeconds: 30,
    actions: [],
    ...extra,
  };
}

function run(serviceId: string, startedAt: number, finishedAt: number | null) {
  return {
    runId: `${serviceId}-${startedAt}`,
    revision: 1,
    serviceId,
    actionId: null,
    startedAt,
    finishedAt,
    deadlineAt: startedAt + 35_000,
    exitCode: finishedAt === null ? null : 0,
    error: null,
    stdout: "",
    stderr: "",
    truncated: false,
  };
}

function fakeNative(snapshot: object) {
  const calls: string[] = [];
  const native: UtilitiesNative = {
    utilitiesSnapshot: () => JSON.stringify(snapshot),
    importUtilities: () => {
      calls.push("import");
      throw new Error("Grant T3 the Termux RUN_COMMAND permission.");
    },
    checkUtility: (serviceId, revision) => calls.push(`check ${serviceId} ${revision}`),
    runUtilityAction: (serviceId, actionId) => calls.push(`action ${serviceId} ${actionId}`),
  };
  return { native, calls };
}

const host = { appActive: () => true, onAppActive: () => () => {}, now: () => NOW };

describe("Nitro device utilities", () => {
  it("starts bounded checks only for enabled services that are due and not mid-action", () => {
    const { native, calls } = fakeNative({
      config: {
        version: 1,
        services: [
          service("never-checked"),
          service("fresh"),
          service("stale"),
          service("disabled", { enabled: false }),
          service("acting"),
          service("manual-only", { intervalSeconds: 0 }),
        ],
      },
      configPath: "~/.config/t3-utilities/dashboard.json",
      revision: 1,
      error: null,
      checks: [
        run("fresh", NOW - 5_000, NOW - 4_000),
        run("stale", NOW - 61_000, NOW - 60_000),
        run("manual-only", NOW - 600_000, NOW - 599_000),
      ],
      actions: [run("acting", NOW - 1_000, null)],
    });
    const utilities = makeUtilitiesController(native, host);
    utilities.refresh();
    expect(calls).toEqual(["check never-checked 1", "check stale 1"]);
    calls.length = 0;
    utilities.refresh(true);
    expect(calls).toEqual([
      "check never-checked 1",
      "check fresh 1",
      "check stale 1",
      "check manual-only 1",
    ]);
  });

  it("keeps the last snapshot and shows an unknown aggregate when Termux refuses", () => {
    const { native, calls } = fakeNative({
      config: null,
      configPath: "~/.config/t3-utilities/dashboard.json",
      revision: 0,
      error: null,
      checks: [],
      actions: [],
    });
    const utilities = makeUtilitiesController(native, host);
    utilities.refresh();
    const before = utilities.getState().snapshot;
    utilities.importConfig();
    expect(calls).toEqual(["import"]);
    const view = utilitiesView(utilities.getState());
    expect(view.snapshot).toBe(before);
    expect(view.error).toContain("RUN_COMMAND");
    expect(view.aggregate).toBe("unknown");
  });

  it("is inert without the native module", () => {
    const utilities = makeUtilitiesController(null, host);
    utilities.refresh(true);
    expect(utilities.available).toBe(false);
    expect(utilities.getState().snapshot).toBeNull();
  });
});
