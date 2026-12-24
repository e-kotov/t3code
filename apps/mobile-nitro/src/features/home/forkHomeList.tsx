import { useAtomValue } from "@effect/atom-react";
import {
  type EnvironmentPresentation,
  slurmJobCountdownLabel,
} from "@t3tools/client-runtime/connection";
import { collapsedMachineGroupsAtom } from "@t3tools/client-runtime/state/machine-group-collapse";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import type {
  ThreadListLayout,
  ThreadListRowItem,
  ThreadListProjectFolders,
} from "@t3tools/client-runtime/state/thread-list";
import type { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import { msg } from "gt-i18n";
import { useCallback, useMemo } from "react";
import { type ListDataSourceConfig, type ListRenderers, View } from "nitro-ui-renderer";

import { type MessageResolver, useMessages } from "../../i18n/messages.ts";
import { environmentPresentations } from "../../state/environments.ts";
import {
  forkConversationOptionsAtom,
  saveForkConversationOptions,
} from "../../state/forkConversationOptions.ts";
import { preferencesAtom, savePreferences } from "../../state/preferences.ts";
import { threadListEnvironmentsAtom, workspaceConnections } from "../../state/threadList.ts";
import { useTheme } from "../../ui/theme.ts";
import { ForkMachineHeader } from "./ForkMachineHeader.tsx";
import {
  arrangeForkConversationItems,
  arrangeForkConversationLayout,
  configureForkProjectFolders,
  countOpenThreadsByMachine,
  countWorkingInScope,
  type ForkConversationListItem,
  type ForkConversationOptions,
  forkConversationFilterGroups,
  forkConversationOrderLocked,
  type ForkMachineHeaderListItem,
  type ForkPendingTask,
  type ForkWorkingDividerListItem,
  isForkListItem,
  machineFilterLabel,
  machineSummary,
} from "./forkConversationList.ts";

/** The fork's Home list cells, joined to HomeScreen's `Rows`. */
export type Rows = {
  forkMachineHeader: { readonly item: ForkMachineHeaderListItem; readonly sidebarPane: boolean };
  forkWorkingDivider: { readonly sidebarPane: boolean };
};

function WorkingDivider(props: { readonly sidebarPane: boolean }) {
  const theme = useTheme();
  return (
    <View layout={{ paddingLeft: 20, paddingRight: 20, paddingTop: 10, paddingBottom: 6 }}>
      <View
        layout={{ height: 1 }}
        style={{ background: props.sidebarPane ? theme.drawerBorder : theme.border }}
      />
    </View>
  );
}

export const renderers: ListRenderers<Rows> = {
  forkMachineHeader: ({ item }) => (
    <ForkMachineHeader item={item.data.item} sidebarPane={item.data.sidebarPane} />
  ),
  forkWorkingDivider: ({ item }) => <WorkingDivider sidebarPane={item.data.sidebarPane} />,
};

export const rowContent: NonNullable<ListDataSourceConfig<Rows>["isContentEqualByType"]> = {
  forkMachineHeader: (left, right) =>
    left.data.sidebarPane === right.data.sidebarPane &&
    left.data.item.label === right.data.item.label &&
    left.data.item.position === right.data.item.position &&
    left.data.item.count === right.data.item.count &&
    left.data.item.visibleMachines.every(
      (id, index) => id === right.data.item.visibleMachines[index],
    ) &&
    left.data.item.machineKind === right.data.item.machineKind &&
    left.data.item.collapsible === right.data.item.collapsible &&
    left.data.item.collapsed === right.data.item.collapsed,
  forkWorkingDivider: (left, right) => left.data.sidebarPane === right.data.sidebarPane,
};

export const isRow = isForkListItem;
export { settledShelfPagePolicy } from "./forkConversationList.ts";

export function row(
  entry: ForkMachineHeaderListItem | ForkWorkingDividerListItem,
  sidebarPane: boolean,
) {
  return entry.type === "fork-machine-header"
    ? {
        type: "forkMachineHeader" as const,
        key: entry.key,
        data: { item: entry, sidebarPane },
      }
    : { type: "forkWorkingDivider" as const, key: entry.key, data: { sidebarPane } };
}

function slurmTimeLeftKey(presentations: ReadonlyMap<EnvironmentId, EnvironmentPresentation>) {
  return [...presentations]
    .map(([environmentId, presentation]) => {
      const label = slurmJobCountdownLabel(
        presentation.serverConfig?.slurmJobStatus,
        presentation.connection.phase === "connected",
      );
      return label === null ? "" : `${environmentId}\t${label}`;
    })
    .filter(Boolean)
    .join("\n");
}

function updateOptions(patch: Partial<ForkConversationOptions>) {
  // Working only shows the Working shelf's rows, so a folded shelf would read as empty.
  if (patch.workingOnly === true) void savePreferences({ threadListWorkingShelfExpanded: true });
  saveForkConversationOptions(patch);
}

/**
 * The fork's Home list state: saved sort, grouping and Working filters, their menus, and
 * environment filter labels with open-thread counts and Slurm time left.
 */
export function useList(
  threads: ReadonlyArray<EnvironmentThreadShell>,
  environmentFilter: EnvironmentId | "all",
  projectRefs: ReadonlyArray<{
    readonly environmentId: EnvironmentId;
    readonly projectId: ProjectId;
  }> | null,
  searching: boolean,
) {
  const m = useMessages();
  const options = useAtomValue(forkConversationOptionsAtom);
  const collapsedMachineGroups = useAtomValue(collapsedMachineGroupsAtom);
  const environments = useAtomValue(workspaceConnections.environmentsAtom);
  const machineKinds = useAtomValue(
    threadListEnvironmentsAtom,
    (list) => list.machineByEnvironmentId,
  );
  const workingShelfEnabled = useAtomValue(preferencesAtom, (saved) => saved.workingShelfEnabled);
  // An inline selector runs on each render, so the countdowns follow Home's minute tick, and
  // the string keeps other presentation changes from re-rendering Home.
  const slurmKey = useAtomValue(environmentPresentations.presentationsAtom, (presentations) =>
    slurmTimeLeftKey(presentations),
  );
  const slurmLabels = useMemo(
    () =>
      new Map(
        slurmKey
          .split("\n")
          .filter(Boolean)
          .map((line) => line.split("\t") as [string, string]),
      ),
    [slurmKey],
  );
  const counts = useMemo(() => countOpenThreadsByMachine(threads), [threads]);
  const workingCount = useMemo(
    () =>
      countWorkingInScope(
        threads,
        environmentFilter === "all" ? null : environmentFilter,
        projectRefs,
      ),
    [threads, environmentFilter, projectRefs],
  );
  const labels = useMemo(
    () =>
      new Map(
        environments.map((entry) => [String(entry.environmentId), entry.environmentLabel] as const),
      ),
    [environments],
  );
  const filterGroups = useMemo(
    () =>
      forkConversationFilterGroups(
        {
          options,
          workingCount,
          workingShelfEnabled,
          machineSummary: counts.size > 0 ? machineSummary(counts) : null,
          update: updateOptions,
        },
        m,
      ),
    [options, workingCount, workingShelfEnabled, counts, m],
  );
  const environmentLabel = useCallback(
    (environment: { readonly environmentId: EnvironmentId; readonly environmentLabel: string }) =>
      machineFilterLabel(
        environment.environmentLabel,
        counts.get(environment.environmentId),
        slurmLabels.get(environment.environmentId) ?? null,
      ),
    [counts, slurmLabels],
  );
  return useMemo(
    () => ({
      options,
      searching,
      labels,
      machineKinds,
      collapsedMachineGroups,
      filterGroups,
      environmentLabel,
      locked: forkConversationOrderLocked(options),
    }),
    [
      options,
      searching,
      labels,
      machineKinds,
      collapsedMachineGroups,
      filterGroups,
      environmentLabel,
    ],
  );
}

type ForkList = ReturnType<typeof useList>;

export function useFolderList(
  fork: ForkList,
  threads: ReadonlyArray<EnvironmentThreadShell>,
  projectFolders: ThreadListProjectFolders | null,
  now: string,
) {
  const { options, searching } = fork;
  return useMemo(
    () => configureForkProjectFolders(threads, projectFolders, options, searching, Date.parse(now)),
    [threads, projectFolders, options, searching, now],
  );
}

/** Applies the fork sort and Working-only filter to the upstream layout. */
export function useLayout(fork: ForkList, layout: ThreadListLayout, now: string) {
  const { options, searching } = fork;
  return useMemo(
    () => arrangeForkConversationLayout(layout, options, searching, Date.parse(now)),
    [layout, options, searching, now],
  );
}

/** Adds machine headers, Working first and machine folding to the upstream rows. */
export function useItems<P extends ForkPendingTask>(
  fork: ForkList,
  items: ReadonlyArray<ThreadListRowItem<P>>,
  selectedThreadKey: string | null,
): ReadonlyArray<ForkConversationListItem<P>> {
  const m = useMessages();
  const { options, searching, labels, machineKinds, collapsedMachineGroups } = fork;
  return useMemo(
    () =>
      arrangeForkConversationItems(
        items,
        {
          options,
          searching,
          labels,
          machineKinds,
          collapsedMachineGroups,
          selectedThreadKey,
        },
        m,
      ),
    [items, options, searching, labels, machineKinds, collapsedMachineGroups, selectedThreadKey, m],
  );
}

export function workingEmpty(m: MessageResolver) {
  return {
    title: m(msg("No working threads")),
    detail: m(msg("Select Show all to see the rest of your conversations.")),
  };
}
