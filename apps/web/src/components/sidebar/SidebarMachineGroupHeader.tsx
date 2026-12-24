import { useGT } from "gt-react";
import { sidebarListItemId } from "../Sidebar.logic";
import { SortableSidebarMarker } from "./SidebarListMarkers";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  PinIcon,
} from "lucide-react";

import { updateClientSettings, useClientSettings } from "../../hooks/useSettings";
import { useEnvironmentMachines, usePrimaryEnvironmentId } from "../../state/environments";
import { CacheWarmingMachineToggle } from "../CacheWarmingToggle";
import { EnvironmentMachineIcon } from "../EnvironmentMachineIcon";
import { MachineGroupConnectionStatus } from "../MachineGroupConnectionStatus";
import { MachineGroupSlurmTime } from "../MachineGroupSlurmTime";
import type { SidebarListItem } from "../Sidebar.logic";
import { moveMachineGroup, type SidebarConversationView } from "./sidebarConversationGroups";

import { machineGroupKey } from "@t3tools/client-runtime/state/machine-group-collapse";
import { useMachineGroupCollapse } from "./machineGroupCollapse";
import { useUiStateStore } from "../../uiStateStore";

export function useSidebarConversationView(
  selectedThreadKey: string | null = null,
): SidebarConversationView {
  const sortOrder = useClientSettings((s) => s.sidebarConversationSortOrder);
  const grouping = useClientSettings((s) => s.sidebarConversationGrouping);
  const machineOrder = useClientSettings((s) => s.sidebarConversationMachineOrder);
  const primaryEnvironmentId = usePrimaryEnvironmentId();
  const { collapsedMachineGroups } = useMachineGroupCollapse();
  const projectExpandedById = useUiStateStore((s) => s.projectExpandedById);
  const collapsedProjectFolders = Object.entries(projectExpandedById)
    .filter(([, expanded]) => !expanded)
    .map(([key]) => key);
  return {
    sortOrder,
    grouping,
    machineOrder,
    primaryEnvironmentId,
    collapsedMachineGroups,
    collapsedProjectFolders,
    selectedThreadKey,
  };
}

export function SidebarMachineGroupHeader(props: {
  readonly item: Extract<SidebarListItem, { kind: "marker" }>;
  readonly labelById: ReadonlyMap<EnvironmentId, string>;
  /** All sidebar threads: moving a machine reorders every machine that has rows. */
  readonly threads: readonly EnvironmentThreadShell[];
}) {
  const gt = useGT();
  const { environmentId, groupPosition, groupCount, section } = props.item;
  const view = useSidebarConversationView();
  const { collapsedMachineGroups, toggleMachineGroup } = useMachineGroupCollapse();
  const collapsed =
    environmentId !== undefined &&
    collapsedMachineGroups.includes(machineGroupKey(environmentId, section));
  const machineById = useEnvironmentMachines();
  const label = environmentId ? (props.labelById.get(environmentId) ?? "Machine") : "Machine";
  const canReorder = useUiStateStore(
    (s) => !s.sidebarEnvironmentScopeId && s.sidebarExcludedEnvironmentIds.length === 0,
  );
  const move = (delta: -1 | 1) => {
    if (!environmentId || !canReorder) return;
    const order = moveMachineGroup(
      props.threads.map((thread) => thread.environmentId),
      view,
      environmentId,
      delta,
    );
    if (order) void updateClientSettings({ sidebarConversationMachineOrder: order });
  };
  return (
    <div className="mx-2 mt-2 flex items-center gap-1 border-t border-sidebar-border/60 pt-2 text-3xs font-medium uppercase tracking-wide text-sidebar-muted-foreground/70">
      {environmentId ? <MachineGroupConnectionStatus environmentId={environmentId} /> : null}
      {section === "pinned" ? (
        <PinIcon role="img" aria-label={gt`Pinned`} className="size-3 shrink-0" />
      ) : null}
      {environmentId ? (
        <EnvironmentMachineIcon
          kind={machineById.get(environmentId) ?? "server"}
          className="size-3 shrink-0"
        />
      ) : null}
      <span className="min-w-0 flex-1 truncate">
        {label}
        {environmentId ? <MachineGroupSlurmTime environmentId={environmentId} /> : null}
      </span>
      {environmentId ? (
        <CacheWarmingMachineToggle environmentId={environmentId} threads={props.threads} />
      ) : null}
      {environmentId && groupPosition !== undefined && groupCount !== undefined ? (
        <span className="flex shrink-0">
          <button
            type="button"
            aria-label={gt`Move machine group up`}
            disabled={!canReorder || groupPosition === 0}
            className="rounded p-1 hover:bg-accent disabled:opacity-30"
            onClick={(event) => {
              event.stopPropagation();
              move(-1);
            }}
          >
            <ArrowUpIcon className="size-3" />
          </button>
          <button
            type="button"
            aria-label={gt`Move machine group down`}
            disabled={!canReorder || groupPosition === groupCount - 1}
            className="rounded p-1 hover:bg-accent disabled:opacity-30"
            onClick={(event) => {
              event.stopPropagation();
              move(1);
            }}
          >
            <ArrowDownIcon className="size-3" />
          </button>
          <button
            type="button"
            aria-label={
              collapsed
                ? gt`Expand ${{ label }} machine group`
                : gt`Collapse ${{ label }} machine group`
            }
            aria-expanded={!collapsed}
            className="rounded p-1 hover:bg-accent"
            onClick={(event) => {
              event.stopPropagation();
              toggleMachineGroup(environmentId, section);
            }}
          >
            {collapsed ? (
              <ChevronRightIcon className="size-3" />
            ) : (
              <ChevronDownIcon className="size-3" />
            )}
          </button>
        </span>
      ) : null}
    </div>
  );
}

export function SortableMachineGroupHeader(props: Parameters<typeof SidebarMachineGroupHeader>[0]) {
  return (
    <SortableSidebarMarker id={sidebarListItemId(props.item)} marker={props.item.marker}>
      <SidebarMachineGroupHeader {...props} />
    </SortableSidebarMarker>
  );
}
