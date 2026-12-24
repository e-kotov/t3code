import { useAtomValue } from "@effect/atom-react";
import {
  createSlurmCountdownClock,
  type EnvironmentPresentation,
  machineGroupConnectionStatus,
  slurmJobCountdownLabel,
} from "@t3tools/client-runtime/connection";
import {
  collapsedMachineGroupsAtom,
  machineGroupKey,
  toggleCollapsedMachineGroup,
} from "@t3tools/client-runtime/state/machine-group-collapse";
import { runAtomCommand } from "@t3tools/client-runtime/state/runtime";
import { AuthSettingsWriteScope } from "@t3tools/contracts/auth";
import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import {
  cacheWarmingState,
  hotCacheThreadIds,
  resolveCodexCacheWarmAfterMinutes,
  resolveNeonCacheWarmAfterMinutes,
} from "@t3tools/shared/cacheHud";
import { msg } from "gt-i18n";
import { useCallback, useSyncExternalStore } from "react";
import { Text, View } from "nitro-ui-renderer";

import { useMessages } from "../../i18n/messages.ts";
import { currentAppState, onAppStateChange } from "../../platform/deviceSignals.ts";
import {
  forkConversationOptionsAtom,
  saveForkConversationOptions,
} from "../../state/forkConversationOptions.ts";
import { environmentPresentations } from "../../state/environments.ts";
import { appAtomRegistry } from "../../state/registry.ts";
import { serverEnvironment, useEnvironmentScope } from "../../state/server.ts";
import { workspaceConnections } from "../../state/threadList.ts";
import { environmentThreadShells } from "../../state/threads.ts";
import { Icon } from "../../ui/Icon.tsx";
import { Pressable } from "../../ui/Pressable.tsx";
import { useTheme } from "../../ui/theme.ts";
import { phaseColor } from "../settings/environmentStatus.ts";
import { useNowMinuteMs } from "../usage/UsageLimits.tsx";
import { type ForkMachineHeaderListItem, moveMachineInOrder } from "./forkConversationList.ts";
import { ENVIRONMENT_MACHINE_SYMBOLS } from "./ThreadListRow.tsx";

const SIDEBAR_EDGE_INSET = 18.5;

const subscribeSlurmClock = createSlurmCountdownClock(
  () => currentAppState() !== "background",
  (refresh) => onAppStateChange(() => refresh()),
);

function useMachinePresentation(environmentId: string): EnvironmentPresentation | undefined {
  return useAtomValue(environmentPresentations.presentationsAtom, (presentations) =>
    presentations.get(EnvironmentId.make(environmentId)),
  );
}

/** apps/mobile's MachineGroupSlurmTime: the Slurm walltime left, ticking once a minute. */
function useSlurmTimeLeft(presentation: EnvironmentPresentation | undefined) {
  const status = presentation?.serverConfig?.slurmJobStatus;
  const connected = presentation?.connection.phase === "connected";
  const snapshot = useCallback(
    () => slurmJobCountdownLabel(status, connected),
    [status, connected],
  );
  const subscribe = useCallback(
    (listener: () => void) => (status ? subscribeSlurmClock(listener) : () => {}),
    [status],
  );
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

function moveMachine(item: ForkMachineHeaderListItem, delta: -1 | 1) {
  const ordered = moveMachineInOrder(
    appAtomRegistry
      .get(workspaceConnections.environmentsAtom)
      .map((environment) => String(environment.environmentId)),
    appAtomRegistry.get(forkConversationOptionsAtom).machineOrder,
    item.environmentId,
    delta,
    item.visibleMachines,
  );
  if (ordered !== null) saveForkConversationOptions({ machineOrder: ordered });
}

function toggleMachineGroup(item: ForkMachineHeaderListItem) {
  appAtomRegistry.set(
    collapsedMachineGroupsAtom,
    toggleCollapsedMachineGroup(
      appAtomRegistry.get(collapsedMachineGroupsAtom),
      machineGroupKey(item.environmentId, item.section),
    ),
  );
}

/**
 * apps/mobile's machine group heading: connection status, the machine's name and Slurm time,
 * then its warm switch, move arrows and fold chevron.
 */
export function ForkMachineHeader(props: {
  readonly item: ForkMachineHeaderListItem;
  readonly sidebarPane: boolean;
}) {
  const { item, sidebarPane } = props;
  const theme = useTheme();
  const m = useMessages();
  const presentation = useMachinePresentation(item.environmentId);
  const slurm = useSlurmTimeLeft(presentation);
  const phase = presentation?.connection.phase;
  const status =
    presentation === undefined
      ? null
      : machineGroupConnectionStatus(presentation.entry.target.label, phase, m);
  const color = sidebarPane ? theme.drawerForegroundMuted : theme.tertiary;
  const line = sidebarPane ? theme.drawerBorder : theme.border;
  const machineSymbol =
    item.machineKind === undefined ? undefined : ENVIRONMENT_MACHINE_SYMBOLS[item.machineKind];
  return (
    <View
      layout={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        minHeight: 32,
        marginTop: 12,
        paddingLeft: sidebarPane ? SIDEBAR_EDGE_INSET : 20,
        paddingRight: sidebarPane ? SIDEBAR_EDGE_INSET : 20,
      }}
    >
      {status !== null && phase !== undefined ? (
        <View
          layout={{ width: 8, height: 8 }}
          style={{ background: phaseColor(theme, phase), cornerRadius: 4 }}
        />
      ) : null}
      {item.section === "pinned" ? <Icon name="pin" size={13} color={color} /> : null}
      {machineSymbol === undefined ? null : <Icon name={machineSymbol} size={13} color={color} />}
      <Text fontSize={12} fontWeight="medium" color={color} numberOfLines={1}>
        {slurm === null ? item.label : `${item.label} ${slurm}`}
      </Text>
      <View layout={{ flex: 1, height: 1 }} style={{ background: line }} />
      <ForkMachineWarmToggle environmentId={EnvironmentId.make(item.environmentId)} />
      {item.count > 1
        ? ([-1, 1] as const).map((delta) => {
            const disabled = delta < 0 ? item.position === 0 : item.position === item.count - 1;
            const icon = (
              <Icon
                name={delta < 0 ? "arrow.up" : "arrow.down"}
                size={12}
                color={color}
                {...(disabled ? { opacity: 0.35 } : {})}
              />
            );
            return disabled ? (
              <View key={delta} layout={CONTROL_LAYOUT}>
                {icon}
              </View>
            ) : (
              <Pressable
                key={delta}
                layout={CONTROL_LAYOUT}
                onPress={() => moveMachine(item, delta)}
              >
                {icon}
              </Pressable>
            );
          })
        : null}
      {item.collapsible ? (
        <Pressable layout={CONTROL_LAYOUT} onPress={() => toggleMachineGroup(item)}>
          <Icon name={item.collapsed ? "chevron.right" : "chevron.down"} size={12} color={color} />
        </Pressable>
      ) : null}
    </View>
  );
}

const CONTROL_LAYOUT = {
  width: 28,
  height: 28,
  alignItems: "center" as const,
  justifyContent: "center" as const,
};

/**
 * apps/mobile's CacheWarmingMachineControl: warms or cools every conversation on the machine
 * whose cache is still warm. Hidden while there is none, or while a machine idle policy rules.
 */
function ForkMachineWarmToggle(props: { readonly environmentId: EnvironmentId }) {
  const theme = useTheme();
  const m = useMessages();
  const threads = useAtomValue(environmentThreadShells.threadShellsAtom);
  const now = useNowMinuteMs();
  const config = useAtomValue(serverEnvironment.configValueAtom(props.environmentId));
  const canWrite = useEnvironmentScope(props.environmentId, AuthSettingsWriteScope);
  const settings = config?.settings;
  const hotThreadIds = hotCacheThreadIds(
    threads.filter((thread) => thread.environmentId === props.environmentId),
    now,
    resolveCodexCacheWarmAfterMinutes(config),
    resolveNeonCacheWarmAfterMinutes(config),
  );
  if (settings?.machineIdlePolicy !== undefined || hotThreadIds.length === 0) return null;
  const state = cacheWarmingState(hotThreadIds, settings?.cacheWarmingSessions);
  const on = state === "on";
  const label =
    state === "mixed" ? m(msg("Warm: Mixed")) : on ? m(msg("Warm: On")) : m(msg("Warm: Off"));
  const pill = (
    <View
      layout={{
        minHeight: 24,
        paddingLeft: 8,
        paddingRight: 8,
        borderWidth: 1,
        alignItems: "center",
        justifyContent: "center",
      }}
      style={{
        background: on ? theme.primary : undefined,
        borderColor: on ? theme.primary : theme.border,
        cornerRadius: 12,
        ...(canWrite ? {} : { opacity: 0.4 }),
      }}
    >
      <Text
        fontSize={11}
        fontWeight="medium"
        color={on ? theme.primaryForeground : theme.muted}
        numberOfLines={1}
      >
        {label}
      </Text>
    </View>
  );
  if (!canWrite) return pill;
  return (
    <Pressable
      onPress={() =>
        void runAtomCommand(appAtomRegistry, serverEnvironment.updateSettings, {
          environmentId: props.environmentId,
          input: {
            patch: {
              cacheWarmingSessions: Object.fromEntries(hotThreadIds.map((id) => [id, !on])),
            },
          },
        })
      }
    >
      {pill}
    </Pressable>
  );
}
