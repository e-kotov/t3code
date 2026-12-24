import { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import { describe, expect, it } from "vite-plus/test";
import { parsePersistedState } from "../../uiStateStore";
import {
  normalizeSidebarMachineScope,
  sidebarMachineScopeIds,
  scopeSidebarProjectKeysToEnvironments,
  scopedProviderFallbackProjects,
  toggleSidebarMachineScope,
  widenSidebarMachineScope,
  widenSidebarProjectScope,
} from "./sidebarMachineScope";

const mac = EnvironmentId.make("mac");
const gwdg = EnvironmentId.make("gwdg");
const hub = EnvironmentId.make("hub");
const projectId = ProjectId.make("shared-project");
const refs = [mac, gwdg, hub].map((environmentId) => ({ environmentId, projectId }));

describe("machine filter persistence", () => {
  it("restores old single-machine selections and multiple-machine selections", () => {
    for (const scope of [null, "gwdg", ["mac", "gwdg"]]) {
      const restored = parsePersistedState(
        JSON.parse(JSON.stringify({ sidebarEnvironmentScopeId: scope })),
      );
      expect(restored.sidebarEnvironmentScopeId).toEqual(scope);
    }
    expect(normalizeSidebarMachineScope([" mac ", "mac", "", 4, "gwdg"])).toEqual(["mac", "gwdg"]);
    expect(sidebarMachineScopeIds("gwdg")).toEqual([gwdg]);
  });
});

describe("machine and project scope intersection", () => {
  it("includes projects from every chosen machine and excludes the others", () => {
    expect(scopeSidebarProjectKeysToEnvironments(null, [mac, gwdg], refs)).toEqual(
      new Set(["mac:shared-project", "gwdg:shared-project"]),
    );
    expect(
      scopeSidebarProjectKeysToEnvironments(
        new Set(["gwdg:shared-project", "hub:shared-project"]),
        [mac, gwdg],
        refs,
      ),
    ).toEqual(new Set(["gwdg:shared-project"]));
    expect(scopeSidebarProjectKeysToEnvironments(null, [], refs)).toBeNull();
    expect(scopeSidebarProjectKeysToEnvironments(new Set(), [mac, gwdg], refs)).toEqual(new Set());
  });

  it("toggles machines without dropping the others and returns to all after removing the last", () => {
    const both = toggleSidebarMachineScope([mac], gwdg);
    expect(both).toEqual([mac, gwdg]);
    expect(toggleSidebarMachineScope(both, mac)).toEqual([gwdg]);
    expect(normalizeSidebarMachineScope(toggleSidebarMachineScope([gwdg], gwdg))).toBeNull();
  });

  it("keeps provider fallback in selected machines and excludes hidden machines", () => {
    expect(scopedProviderFallbackProjects(refs, mac, "mac", [])).toEqual([refs[0]]);
    expect(scopedProviderFallbackProjects(refs, gwdg, ["mac", "gwdg"], [mac])).toEqual([refs[1]]);
    expect(scopedProviderFallbackProjects(refs, mac, null, [hub])).toEqual(refs.slice(0, 2));
    expect(scopedProviderFallbackProjects(refs, hub, "mac", [])).toEqual([]);
  });
});

describe("opening a thread the filters hide", () => {
  const thread = { environmentId: gwdg };

  it("adds the thread's machine and leaves a filter that already shows it alone", () => {
    expect(widenSidebarMachineScope([mac], thread, true)).toEqual([mac, gwdg]);
    const shown = [mac, gwdg];
    expect(widenSidebarMachineScope(shown, thread, true)).toBe(shown);
    expect(widenSidebarMachineScope([mac], null, true)).toEqual([mac]);
  });

  it("does not turn a missing filter into one, for machines or projects", () => {
    expect(widenSidebarMachineScope([], thread, true)).toEqual([]);
    expect(widenSidebarProjectScope([], [], "api")).toEqual([]);
  });

  it("drops the machine filter when the sidebar offers no project for the thread", () => {
    expect(widenSidebarMachineScope([mac, gwdg], thread, false)).toEqual([]);
  });

  it("adds the project only when the project filter hides the thread", () => {
    const chosen = [{ projectKey: "web" }];
    expect(widenSidebarProjectScope(["web"], chosen, "api")).toEqual(["web", "api"]);
    expect(widenSidebarProjectScope(["web"], chosen, "web")).toEqual(["web"]);
  });
});
