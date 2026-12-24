import type { MessageResolver } from "../../i18n/messages";
import { mSource, msg } from "gt-react-native";
import type { EnvironmentMachineKind } from "@t3tools/contracts/environment";

import {
  compareMachineOrder,
  type ThreadListV2MachineHeaderListItem,
} from "./conversationListOrder";
import { isThreadListRowItem } from "./threadList";

/** Keep machine status reachable when grouping is off or has only one machine. */
export function withMobileMachineContext<T extends { readonly type: string }>(
  items: readonly T[],
  environments: ReadonlyArray<{ readonly environmentId: string; readonly label: string }>,
  machineKinds: ReadonlyMap<string, EnvironmentMachineKind>,
  preferredOrder: readonly string[],
  resolve: MessageResolver = mSource,
): readonly (T | ThreadListV2MachineHeaderListItem)[] {
  const isHeader = (item: T): item is T & ThreadListV2MachineHeaderListItem =>
    item.type === "v2-machine-header";
  const existingHeaders = items.filter(isHeader);
  if (existingHeaders.length > 0) {
    if (existingHeaders.every((header) => header.machineKind !== undefined)) return items;
    return items.map((item) =>
      isHeader(item) && item.machineKind === undefined
        ? { ...item, machineKind: machineKinds.get(item.environmentId) ?? "server" }
        : item,
    );
  }

  const ids = new Set<string>();
  for (const item of items) {
    if (!isThreadListRowItem(item)) continue;
    if (item.type === "list-thread") ids.add(item.item.thread.environmentId);
    if (item.type === "list-pending") ids.add(item.pendingTask.environmentId);
    if (item.type === "list-group") for (const id of item.heading.environmentIds) ids.add(id);
  }
  if (ids.size === 0) return items;

  const labels = new Map(
    environments.map((environment) => [environment.environmentId, environment.label]),
  );
  const ordered = [...ids].sort(compareMachineOrder(preferredOrder));
  const headers: ThreadListV2MachineHeaderListItem[] = ordered.map((environmentId, position) => ({
    type: "v2-machine-header",
    key: `mobile-machine-context:${environmentId}`,
    environmentId,
    label: labels.get(environmentId) ?? resolve(msg("Machine")),
    machineKind: machineKinds.get(environmentId) ?? "server",
    position,
    count: ordered.length,
  }));
  return [...headers, ...items];
}
