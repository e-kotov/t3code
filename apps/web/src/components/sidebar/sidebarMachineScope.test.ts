import { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import { describe, expect, it } from "vite-plus/test";
import { parsePersistedState } from "../../uiStateStore";
import type {
  SidebarProjectGroupMember,
  SidebarProjectSnapshot,
} from "../../sidebarProjectGrouping";
import {
  makeSidebarMachineScopeItems,
  matchesMachineScopeLabel,
  resolveSidebarFolderThreadTarget,
  scopeSidebarProjectRefs,
  selectedSidebarMachineIds,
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

describe("machine scope picker", () => {
  const environments = [
    { environmentId: mac, label: "Mac" },
    { environmentId: gwdg, label: "Lab" },
    { environmentId: hub, label: "Hub" },
  ];
  const items = makeSidebarMachineScopeItems(environments, "Alle Maschinen");

  it("keeps the all-machines sentinel and catalogue labels in order", () => {
    expect(items).toEqual([
      { kind: "machine", value: "all-machines", label: "Alle Maschinen", environmentId: null },
      { kind: "machine", value: "machine:mac", label: "Mac", environmentId: mac },
      { kind: "machine", value: "machine:gwdg", label: "Lab", environmentId: gwdg },
      { kind: "machine", value: "machine:hub", label: "Hub", environmentId: hub },
    ]);
    expect(makeSidebarMachineScopeItems([], "All")).toEqual([
      { kind: "machine", value: "all-machines", label: "All", environmentId: null },
    ]);
  });

  it("matches normalized real machine labels but never the all-machines sentinel", () => {
    const [all, machine] = makeSidebarMachineScopeItems(
      [{ environmentId: mac, label: "Cafe\u0301" }],
      "Café",
    );
    const filter = {
      prefix: "Ca",
      contains(label: string, query: string) {
        return label.startsWith(this.prefix) && label.includes(query);
      },
    };
    expect(matchesMachineScopeLabel(machine!, "é", filter)).toBe(true);
    expect(matchesMachineScopeLabel(machine!, "Lab", filter)).toBe(false);
    expect(matchesMachineScopeLabel(all!, "é", filter)).toBe(false);
  });

  it("resolves saved IDs in catalogue order without selecting the sentinel or missing IDs", () => {
    expect(selectedSidebarMachineIds(items, null)).toEqual([]);
    expect(selectedSidebarMachineIds(items, "gwdg")).toEqual([gwdg]);
    expect(selectedSidebarMachineIds(items, ["hub", "missing", "mac", "hub"])).toEqual([mac, hub]);
    expect(selectedSidebarMachineIds(items, "all-machines")).toEqual([]);
    expect(selectedSidebarMachineIds(items, "missing")).toEqual([]);
    expect(selectedSidebarMachineIds(makeSidebarMachineScopeItems([], "All"), "mac")).toEqual([]);
  });
});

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

describe("machine-scoped folder thread targeting", () => {
  const member = (environmentId: EnvironmentId): SidebarProjectGroupMember => ({
    environmentId,
    id: projectId,
    title: "Shared",
    workspaceRoot: `/work/${environmentId}`,
    repositoryIdentity: null,
    defaultModelSelection: null,
    scripts: [],
    createdAt: "2026-07-01T00:00:00.000Z",
    updatedAt: "2026-07-01T00:00:00.000Z",
    physicalProjectKey: `${environmentId}:shared`,
    environmentLabel: String(environmentId),
  });
  const members = [mac, gwdg, hub].map(member);
  const group: SidebarProjectSnapshot = {
    ...members[0]!,
    projectKey: "group",
    displayName: "Shared",
    groupedProjectCount: 3,
    environmentPresence: "mixed",
    allRemoteMembersAreDesktopLocal: false,
    allRemoteMembersAreWsl: false,
    memberProjects: members,
    memberProjectRefs: refs,
    remoteEnvironmentLabels: ["Lab", "Hub"],
    pinned: false,
    archived: false,
  };

  it("chooses only visible members, retaining preference and all-machine fallback", () => {
    expect(resolveSidebarFolderThreadTarget(group, [gwdg, hub], refs[2]!)).toBe(members[2]);
    expect(resolveSidebarFolderThreadTarget(group, [gwdg], refs[0]!)).toBe(members[1]);
    expect(
      resolveSidebarFolderThreadTarget(group, [EnvironmentId.make("unknown")], refs[0]!),
    ).toBeUndefined();
    expect(resolveSidebarFolderThreadTarget(group, [], refs[0]!)).toBe(members[0]);
    const empty = { ...group, memberProjects: [] };
    expect(resolveSidebarFolderThreadTarget(empty, [], null)).toBe(empty);
    const archived = {
      ...group,
      memberProjects: members.map((m) => ({ ...m, archivedAt: "2026-07-02T00:00:00Z" })),
    };
    expect(resolveSidebarFolderThreadTarget(archived, [gwdg], null)).toBeUndefined();
  });

  it("preserves filtered reference order and duplicates", () => {
    expect(scopeSidebarProjectRefs([group], [hub, mac])).toEqual([refs[0], refs[2]]);
    expect(scopeSidebarProjectRefs([group], [])).toEqual(refs);
    expect(scopeSidebarProjectRefs([group, group], [gwdg])).toEqual([refs[1], refs[1]]);
  });
});
