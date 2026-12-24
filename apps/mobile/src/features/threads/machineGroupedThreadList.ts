import type { MessageResolver } from "../../i18n/messages";
import { mSource, msg } from "gt-react-native";
import { hasWorkingDivider, placeWorkingMainDivider } from "./workingSidebarList";
import {
  machineGroupKey,
  machineGroupThreadVisible,
  type MachineGroupSection,
} from "@t3tools/client-runtime/state/machine-group-collapse";
import type { EnvironmentMachineKind } from "@t3tools/contracts/environment";
import { isSidebarMachineGrouping } from "@t3tools/contracts/fork/sidebarGrouping";
import type { SidebarConversationGrouping } from "@t3tools/contracts/settings";

import {
  compareMachineOrder,
  type ThreadListV2MachineHeaderListItem,
} from "./conversationListOrder";
import { withMobileMachineContext } from "./mobileMachineContext";
import type { ThreadListRowItem, ThreadListThreadRow } from "./threadList";

function isMachineHeader(item: {
  readonly type: string;
}): item is ThreadListV2MachineHeaderListItem {
  return item.type === "v2-machine-header";
}

function isThreadRow<T extends { readonly type: string }>(
  item: T,
): item is T & ThreadListThreadRow {
  return item.type === "list-thread";
}

type GroupRow = Extract<ThreadListRowItem, { readonly type: "list-group" }>;

function isGroupRow(item: { readonly type: string }): item is GroupRow {
  return item.type === "list-group";
}

function threadGroupMember(
  item: { readonly type: string } | undefined,
  heading: GroupRow,
): boolean {
  return (
    item !== undefined &&
    isThreadRow(item) &&
    item.item.thread.group?.id === heading.heading.group.id
  );
}

/**
 * Regroup each shelf by machine without splitting a thread-group heading from its members.
 * A group shared across machines stays intact at its original place in the shelf.
 */
export function groupThreadListV2ItemsByMachine<T extends { readonly type: string }>(
  items: readonly T[],
  labels: ReadonlyMap<string, string>,
  preferredOrder: readonly string[] = [],
  machineKinds: ReadonlyMap<string, EnvironmentMachineKind> = new Map(),
  resolve: MessageResolver = mSource,
): (T | ThreadListV2MachineHeaderListItem)[] {
  const grouped: (T | ThreadListV2MachineHeaderListItem)[] = [];
  let index = 0;
  let shelf: MachineGroupSection = "active";
  let section: MachineGroupSection = shelf;
  const rowsByMachine = new Map<string, T[]>();
  const flush = () => {
    const ids = [...rowsByMachine.keys()].sort(compareMachineOrder(preferredOrder));
    for (const [position, environmentId] of ids.entries()) {
      grouped.push({
        type: "v2-machine-header",
        key: `v2-machine:${index++}:${environmentId}`,
        label: labels.get(environmentId) ?? resolve(msg("Machine")),
        environmentId,
        position,
        count: ids.length,
        machineKind: machineKinds.get(environmentId),
        section,
      });
      grouped.push(...(rowsByMachine.get(environmentId) ?? []));
    }
    rowsByMachine.clear();
  };
  for (let cursor = 0; cursor < items.length;) {
    const item = items[cursor++]!;
    const workingMain = "workingMain" in item && item.workingMain === true;
    if (workingMain) shelf = "active";
    const unit = [item];
    let machine: string | undefined;
    let nextSection: MachineGroupSection = shelf;
    if (isGroupRow(item)) {
      while (threadGroupMember(items[cursor], item)) unit.push(items[cursor++]!);
      machine =
        item.heading.environmentIds.length === 1 ? item.heading.environmentIds[0] : undefined;
      nextSection = item.heading.section;
    } else if (isThreadRow(item)) {
      machine = item.item.thread.environmentId;
      if (item.item.pinned) nextSection = "pinned";
    } else {
      if (item.type === "list-working-shelf") shelf = "working";
      else if (item.type === "list-snoozed-shelf") shelf = "snoozed";
      else if (item.type === "list-settled-shelf") shelf = "settled";
    }
    if (!machine || nextSection !== section || (isThreadRow(item) && hasWorkingDivider(item)))
      flush();
    section = nextSection;
    if (!machine) {
      grouped.push(...unit);
      continue;
    }
    const rows = rowsByMachine.get(machine);
    if (rows) rows.push(...unit);
    else rowsByMachine.set(machine, unit);
  }
  flush();
  return grouped;
}

/**
 * The thread list as the Home screen and sidebar show it: machine sections when
 * grouping by machine, plus a machine summary whenever no section header is shown.
 * Always returns a fresh array.
 */
export function arrangeMobileConversationList<T extends { readonly type: string }>(
  items: readonly T[],
  options: {
    readonly grouping: SidebarConversationGrouping;
    readonly environments: ReadonlyArray<{
      readonly environmentId: string;
      readonly label: string;
    }>;
    readonly machineKinds: ReadonlyMap<string, EnvironmentMachineKind>;
    readonly machineOrder: readonly string[];
    readonly collapsedMachineGroups?: readonly string[];
    readonly selectedThreadKey?: string | null;
    readonly searchQuery?: string;
  },
  resolve: MessageResolver = mSource,
): (T | ThreadListV2MachineHeaderListItem)[] {
  const arranged = isSidebarMachineGrouping(options.grouping)
    ? groupThreadListV2ItemsByMachine(
        items,
        new Map(
          options.environments.map((environment) => [
            String(environment.environmentId),
            environment.label,
          ]),
        ),
        options.machineOrder,
        options.machineKinds,
        resolve,
      )
    : items;
  const withContext = withMobileMachineContext(
    arranged,
    options.environments,
    options.machineKinds,
    options.machineOrder,
    resolve,
  );
  let section: MachineGroupSection = "active";
  let sharedGroup: GroupRow | null = null;
  return placeWorkingMainDivider(
    withContext.flatMap((item): (T | ThreadListV2MachineHeaderListItem)[] => {
      if (isGroupRow(item)) {
        const ids = item.heading.environmentIds;
        sharedGroup = ids.length > 1 ? item : null;
        return isSidebarMachineGrouping(options.grouping) &&
          ids.length === 1 &&
          !options.searchQuery?.trim() &&
          !item.heading.active &&
          options.collapsedMachineGroups?.includes(machineGroupKey(ids[0]!, item.heading.section))
          ? []
          : [item];
      }
      if (sharedGroup && threadGroupMember(item, sharedGroup)) return [item];
      sharedGroup = null;
      if (isMachineHeader(item)) {
        section = item.section ?? "active";
        return [
          {
            ...item,
            collapsible:
              item.section !== undefined &&
              isSidebarMachineGrouping(options.grouping) &&
              !options.searchQuery?.trim(),
          },
        ];
      }
      if (
        isThreadRow(item) &&
        !machineGroupThreadVisible(item.item.thread, { ...options, section })
      ) {
        return [];
      }
      return [item];
    }),
  );
}
