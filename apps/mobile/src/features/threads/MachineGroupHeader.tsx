import { useGT } from "gt-react-native";
import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { EnvironmentMachineKind } from "@t3tools/contracts/environment";
import { memo, type ReactNode } from "react";
import { Pressable, View } from "react-native";

import { EnvironmentMachineSymbol } from "../../components/EnvironmentMachineSymbol";
import { SymbolView } from "../../components/ui/AppSymbol";
import { cn } from "../../lib/cn";
import { CacheWarmingMachineControl } from "./CacheWarmingControls";
import type { ThreadListV2MachineHeaderListItem } from "./conversationListOrder";
import { MachineGroupConnectionStatus } from "./MachineGroupConnectionStatus";
import { MachineGroupSlurmTime } from "./MachineGroupSlurmTime";
import { AppText as Text } from "../../components/ui/AppText";

import {
  machineGroupKey,
  type MachineGroupSection,
} from "@t3tools/client-runtime/state/machine-group-collapse";
import { useMachineGroupCollapse } from "./machineGroupCollapse";

type MoveMachine = (environmentId: string, delta: -1 | 1) => void;

/** Renders a `v2-machine-header` row for the Home list and the sidebar. */
export function renderMachineGroupHeader(
  item: ThreadListV2MachineHeaderListItem,
  pane: "screen" | "sidebar",
  onMove: MoveMachine,
) {
  return (
    <ThreadListV2MachineHeader
      label={item.label}
      pane={pane}
      environmentId={item.environmentId}
      position={item.position}
      count={item.count}
      onMove={onMove}
      machineKind={item.machineKind}
      collapsible={item.collapsible}
      section={item.section}
    />
  );
}

const ThreadListV2MachineHeader = memo(function ThreadListV2MachineHeader(props: {
  readonly label: string;
  readonly pane?: "screen" | "sidebar";
  readonly environmentId?: string;
  readonly position?: number;
  readonly count?: number;
  readonly onMove?: MoveMachine;
  readonly machineKind?: EnvironmentMachineKind;
  readonly collapsible?: boolean;
  readonly section?: MachineGroupSection;
}) {
  const gt = useGT();
  const { environmentId, position, count, onMove } = props;
  const { collapsedMachineGroups, toggleMachineGroup } = useMachineGroupCollapse();
  const collapsed =
    environmentId !== undefined &&
    collapsedMachineGroups.includes(machineGroupKey(environmentId, props.section));
  return (
    <View className={cn("flex-row items-center", props.pane === "sidebar" ? "px-3" : "px-5")}>
      <MachineGroupConnectionStatus environmentId={environmentId} />
      {props.section === "pinned" ? (
        <SymbolView
          name="pin"
          size={13}
          tintColorClassName="accent-foreground-muted"
          type="monochrome"
        />
      ) : null}
      {props.machineKind ? (
        <EnvironmentMachineSymbol
          kind={props.machineKind}
          size={13}
          tintColorClassName="accent-foreground-muted"
        />
      ) : null}
      <View className="flex-1">
        <MachineGroupDivider
          label={
            <>
              {props.label}
              <MachineGroupSlurmTime environmentId={environmentId} />
            </>
          }
          pane={props.pane}
          accessory={
            <>
              {environmentId ? (
                <CacheWarmingMachineControl environmentId={EnvironmentId.make(environmentId)} />
              ) : null}
              {environmentId && position !== undefined && count !== undefined && onMove
                ? ([-1, 1] as const).map((delta) => {
                    const disabled = delta < 0 ? position === 0 : position === count - 1;
                    return (
                      <Pressable
                        key={delta}
                        accessibilityRole="button"
                        accessibilityLabel={
                          delta < 0
                            ? gt`Move ${{ machine: props.label }} machine group up`
                            : gt`Move ${{ machine: props.label }} machine group down`
                        }
                        accessibilityState={{ disabled }}
                        disabled={disabled}
                        className="size-7 items-center justify-center"
                        onPress={() => onMove(environmentId, delta)}
                      >
                        <SymbolView
                          name={delta < 0 ? "arrow.up" : "arrow.down"}
                          size={12}
                          tintColorClassName="accent-foreground-muted"
                          type="monochrome"
                        />
                      </Pressable>
                    );
                  })
                : null}
              {environmentId && props.collapsible ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    collapsed
                      ? gt`Expand ${{ machine: props.label }} machine group`
                      : gt`Collapse ${{ machine: props.label }} machine group`
                  }
                  accessibilityState={{ expanded: !collapsed }}
                  className="size-7 items-center justify-center"
                  onPress={() => toggleMachineGroup(environmentId, props.section)}
                >
                  <SymbolView
                    name={collapsed ? "chevron.right" : "chevron.down"}
                    size={12}
                    tintColorClassName="accent-foreground-muted"
                    type="monochrome"
                  />
                </Pressable>
              ) : null}
            </>
          }
        />
      </View>
    </View>
  );
});

// The machine heading carries fork-only actions; the upstream section divider is
// left unchanged for regular thread rows.
function MachineGroupDivider(props: {
  readonly label: ReactNode;
  readonly pane?: "screen" | "sidebar" | undefined;
  readonly accessory: ReactNode;
}) {
  const sidebar = props.pane === "sidebar";
  return (
    <View className={cn("mb-1.5 mt-4 flex-row items-center gap-2.5", sidebar ? "px-3" : "px-5")}>
      <Text
        className={cn(
          "text-xs font-t3-medium",
          sidebar ? "text-drawer-foreground-muted" : "text-foreground-tertiary",
        )}
      >
        {props.label}
      </Text>
      <View className={cn("h-px flex-1", sidebar ? "bg-drawer-border" : "bg-border")} />
      {props.accessory}
    </View>
  );
}
