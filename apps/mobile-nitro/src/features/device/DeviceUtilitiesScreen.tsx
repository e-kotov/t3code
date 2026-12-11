import {
  createDeviceCommand,
  DEVICE_COMMAND_ICONS,
  DEVICE_COMMANDS_MAX_COUNT,
  latestDeviceCommandRuns,
  reorderDeviceCommand,
  sameDeviceCommands,
  utilityServiceObservation,
  utilityTime,
  type DeviceCommand,
  type DeviceCommandRun,
  type UtilityService,
  type UtilitySnapshot,
} from "@t3tools/contracts";
import { msg } from "gt-i18n";
import { useEffect, useState } from "react";
import { Text, View } from "nitro-ui-renderer";

import { useMessages } from "../../i18n/messages.ts";
import { currentAppState, onAppStateChange } from "../../platform/deviceSignals.ts";
import { t3Platform } from "../../platform/native.ts";
import { GroupedRow, GroupedSection } from "../../ui/Grouped.tsx";
import { Icon } from "../../ui/Icon.tsx";
import { Pressable } from "../../ui/Pressable.tsx";
import { useTheme } from "../../ui/theme.ts";
import {
  ActionRow,
  ConfirmRow,
  FieldRow,
  Note,
  SettingsPage,
  TextBlock,
  ToggleRow,
} from "../settings/controls.tsx";
import {
  clearTermuxWaitingStatus,
  readTermuxCommands,
  requestTermuxPermission,
  runTermuxCommand,
  saveTermuxCommands,
  testTermuxConnection,
} from "./termuxCommands.ts";
import { useDeviceUtilities, utilitiesController, utilityColor } from "./utilities.ts";

const ICONS: Record<DeviceCommand["icon"], string> = {
  terminal: "terminal",
  play: "play",
  stop: "stop.fill",
  server: "server.rack",
  refresh: "arrow.clockwise",
  power: "bolt.circle",
  plug: "cable.connector",
  wrench: "hammer",
};

const errorText = (cause: unknown) => (cause instanceof Error ? cause.message : String(cause));

function readSnapshot(): {
  state: ReturnType<typeof readTermuxCommands> | null;
  error: string | null;
} {
  try {
    return { state: readTermuxCommands(), error: null };
  } catch (cause) {
    return { state: null, error: errorText(cause) };
  }
}

function UtilityServiceCard(props: {
  readonly service: UtilityService;
  readonly snapshot: UtilitySnapshot;
  readonly now: number;
}) {
  const m = useMessages();
  const theme = useTheme();
  const { service, snapshot, now } = props;
  const [expanded, setExpanded] = useState(false);
  const [output, setOutput] = useState(false);
  const observed = utilityServiceObservation(snapshot, service, now);
  const run = snapshot.checks.find((r) => r.serviceId === service.id);
  const actionRun = snapshot.actions.find((r) => r.serviceId === service.id);
  const outputText = [run?.stdout, run?.stderr, actionRun?.stdout, actionRun?.stderr]
    .filter(Boolean)
    .join("\n");
  const color = utilityColor(observed.status, theme.appearance === "dark");
  const mark = observed.status === "unknown" || observed.status === "stale" ? "?" : "●";
  const lastCheck = run ? new Date(run.startedAt).toLocaleString() : m(msg("Never"));
  const rows = [
    <GroupedRow
      key="service"
      title={service.name}
      subtitle={service.target}
      accessory={
        <Text fontSize={15} color={color}>
          {`${mark} ${observed.status}`}
        </Text>
      }
      chevron
      onPress={() => setExpanded(!expanded)}
    />,
  ];
  if (!expanded) return <GroupedSection>{rows}</GroupedSection>;
  rows.push(
    <TextBlock
      key="details"
      lines={[
        observed.reason,
        m(msg`Last check: ${{ time: lastCheck }}`),
        `${m(msg("Last started"))}: ${utilityTime(observed.result?.startedAt ?? null, now)}`,
        `${m(msg("Last restarted"))}: ${utilityTime(observed.result?.lastRestartedAt ?? null, now)}`,
        ...(observed.result?.checks.map(
          (check) =>
            `${check.name}${check.required ? "" : m(msg` · advisory`)}: ${check.status} · ${check.summary}`,
        ) ?? []),
        actionRun
          ? m(
              msg`Action: ${{
                result:
                  actionRun.finishedAt === null
                    ? m(msg`running; awaiting fresh check`)
                    : (actionRun.error ??
                      (actionRun.exitCode === 0
                        ? m(msg`completed; health checked separately`)
                        : m(msg`failed (${{ code: actionRun.exitCode }})`))),
              }}`,
            )
          : null,
      ]}
    />,
  );
  if (service.enabled) {
    for (const action of service.actions) {
      const execute = () =>
        utilitiesController.runAction(service.id, action.id, snapshot.revision);
      const busy = actionRun?.finishedAt === null;
      // Nitro has no alert host: a confirm row's second tap stands in for apps/mobile's dialog.
      rows.push(
        action.confirm || action.scope === "shared" ? (
          <ConfirmRow
            key={`action-${action.id}`}
            icon="play"
            title={`${action.name}…`}
            confirmTitle={
              action.scope === "shared"
                ? m(
                    msg`Run on this phone through Termux → ${{ target: service.target }}
Affects: shared service (other devices may be affected)
${{ command: action.command }}`,
                  )
                : m(
                    msg`Run on this phone through Termux → ${{ target: service.target }}
Affects: this device
${{ command: action.command }}`,
                  )
            }
            disabled={busy}
            destructive={action.scope === "shared"}
            onConfirm={execute}
          />
        ) : (
          <ActionRow
            key={`action-${action.id}`}
            icon="play"
            title={`${action.name}…`}
            disabled={busy}
            onPress={execute}
          />
        ),
      );
    }
  }
  rows.push(
    <ActionRow
      key="output"
      icon="doc.text"
      title={output ? m(msg`Hide output`) : m(msg`Check and action output`)}
      onPress={() => setOutput(!output)}
    />,
  );
  if (output) rows.push(<TextBlock key="text" lines={[outputText || m(msg`No output.`)]} />);
  return <GroupedSection>{rows}</GroupedSection>;
}

function UtilitiesSections() {
  const m = useMessages();
  const { snapshot, error, now, statuses } = useDeviceUtilities();
  const [settings, setSettings] = useState(false);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Refresh the native utility checks when their dashboard becomes visible.
  useEffect(() => {
    utilitiesController.refresh(true);
  }, []);
  if (!utilitiesController.available) {
    return (
      <Note key="unavailable">
        {m(
          msg(
            "Install a native build with Utilities support. Existing commands remain available below.",
          ),
        )}
      </Note>
    );
  }
  const counts = [...new Set(statuses)]
    .map((s) => `${statuses.filter((v) => v === s).length} ${s}`)
    .join(" · ");
  const problem = error ?? snapshot?.error ?? null;
  return (
    <View layout={{ gap: 28 }}>
      <GroupedSection key="services" title={m(msg("Services"))}>
        <ActionRow
          key="check"
          icon="arrow.clockwise"
          title={m(msg`Check now`)}
          onPress={() => utilitiesController.refresh(true)}
        />
        {counts || problem ? (
          <TextBlock
            key="summary"
            lines={[counts, problem]}
            {...(problem ? { tone: "danger" as const } : {})}
          />
        ) : null}
        <ActionRow
          key="configure"
          icon="slider.horizontal.3"
          title={settings ? m(msg`Hide configuration`) : m(msg`Configure utilities…`)}
          onPress={() => setSettings(!settings)}
        />
      </GroupedSection>
      {snapshot?.config?.services.map((service) => (
        <UtilityServiceCard
          key={`${snapshot.revision}:${service.id}`}
          service={service}
          snapshot={snapshot}
          now={now}
        />
      ))}
      {settings || !snapshot?.config ? (
        <GroupedSection key="configuration" title={m(msg("Dashboard configuration"))}>
          <TextBlock
            key="path"
            // oxlint-disable-next-line t3code/no-untranslated-copy -- A file path stays English.
            title="~/.config/t3-utilities/dashboard.json"
            lines={[
              m(
                msg(
                  "Managed by phone chezmoi in Termux’s home. T3 imports a device-local copy through Termux. Install coreutils in Termux for bounded checks.",
                ),
              ),
              m(
                msg(
                  "Refresh and expiry intervals come from the file. Checks pause while T3 is in the background.",
                ),
              ),
            ]}
          />
          <ActionRow
            key="import"
            icon="tray.and.arrow.down"
            title={m(msg`Import / reload from Termux`)}
            onPress={utilitiesController.importConfig}
          />
        </GroupedSection>
      ) : null}
      <Note key="termux-note">
        {m(msg("Runs through this phone’s Termux, using its scripts and credentials."))}
      </Note>
    </View>
  );
}

/**
 * apps/mobile's Android Utilities screen: device service health from Termux, then the phone's
 * own Termux commands. Commands and results never leave the phone.
 */
export function DeviceUtilitiesScreen() {
  const m = useMessages();
  const theme = useTheme();
  const [{ state, error }, setSnapshot] = useState(readSnapshot);
  const setError = (next: string | null) =>
    setSnapshot((previous) => ({ ...previous, error: next }));
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<ReadonlyArray<DeviceCommand> | null>(null);
  const [editBaseline, setEditBaseline] = useState<ReadonlyArray<DeviceCommand>>([]);
  const [outputId, setOutputId] = useState<string | null>(null);
  const [active, setActive] = useState(() => currentAppState() === "active");
  const refresh = () => setSnapshot(readSnapshot());
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Refresh commands when the app returns to the foreground.
  useEffect(
    () =>
      onAppStateChange((value) => {
        setActive(value === "active");
        if (value === "active") setSnapshot(readSnapshot());
      }),
    [],
  );
  const running = state?.runs.some((run) => run.status === "running") ?? false;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Poll Termux results while a command runs and the app is active.
  useEffect(() => {
    if (!running || !active) return;
    const timer = setInterval(() => setSnapshot(readSnapshot()), 1500);
    return () => clearInterval(timer);
  }, [running, active]);

  const items = draft ?? state?.commands ?? [];
  const dirty = editing && draft !== null && !sameDeviceCommands(draft, editBaseline);
  const runs = latestDeviceCommandRuns(state?.runs ?? []);
  const output = state?.runs.find((run) => run.runId === outputId);
  const probe = runs.__termux_setup_probe__;
  const ready = state?.installed === true && state.permissionGranted;

  function perform(action: () => void) {
    try {
      action();
      refresh();
    } catch (cause) {
      setError(errorText(cause));
    }
  }
  function update(id: string, patch: Partial<DeviceCommand>) {
    setDraft(items.map((command) => (command.id === id ? { ...command, ...patch } : command)));
  }
  function startEditing() {
    setEditBaseline(state?.commands ?? []);
    setDraft(state?.commands ?? []);
    setEditing(true);
  }
  function save() {
    try {
      saveTermuxCommands(items);
      setDraft(null);
      setEditing(false);
      refresh();
    } catch (cause) {
      setError(errorText(cause));
    }
  }
  function resultLabel(run: DeviceCommandRun | undefined) {
    if (!run) return m(msg`Ready`);
    if (run.status === "running") return m(msg`Running · waiting for Termux result`);
    if (run.status === "succeeded") return m(msg`Finished`);
    return (
      run.error ??
      (run.exitCode === null ? m(msg`Failed`) : m(msg`Failed · exit ${{ code: run.exitCode }}`))
    );
  }

  return (
    <SettingsPage>
      <UtilitiesSections key="utilities" />
      <GroupedSection key="setup" title={m(msg`Termux setup`)}>
        <TextBlock
          key="status"
          lines={[
            state
              ? `${state.installed ? m(msg`Termux installed`) : m(msg`Install Termux first`)} · ${
                  state.permissionGranted ? m(msg`Permission granted`) : m(msg`Permission needed`)
                }`
              : null,
            m(
              msg(
                "Enable allow-external-apps = true in ~/.termux/termux.properties. Test the connection to verify it.",
              ),
            ),
            probe ? resultLabel(probe) : null,
          ]}
        />
        {state && !state.permissionGranted && state.installed ? (
          <ActionRow
            key="grant"
            icon="checkmark.shield"
            title={m(msg`Grant permission`)}
            onPress={() =>
              void requestTermuxPermission()
                .then(refresh)
                .catch((cause: unknown) => setError(errorText(cause)))
            }
          />
        ) : null}
        <ActionRow
          key="settings"
          icon="gearshape"
          title={m(msg`Android settings`)}
          onPress={() => t3Platform().openAppSettings()}
        />
        <ActionRow
          key="test"
          icon="terminal"
          title={probe?.status === "running" ? m(msg`Testing…`) : m(msg`Test connection`)}
          disabled={!ready || probe?.status === "running"}
          onPress={() => perform(testTermuxConnection)}
        />
      </GroupedSection>
      <GroupedSection
        key="commands"
        title={m(msg("Commands"))}
        footer={m(
          msg(
            "Commands run locally in Termux, using this phone’s setup. Output arrives when the command finishes.",
          ),
        )}
      >
        {items.length === 0 ? (
          <TextBlock
            key="empty"
            lines={[m(msg("No commands yet. Tap Edit to add your first command."))]}
          />
        ) : null}
        {items.flatMap((command, index) =>
          editing
            ? [
                <FieldRow
                  key={`${command.id}-name`}
                  placeholder={m(msg`Command name`)}
                  defaultValue={command.name}
                  onChange={(name) => update(command.id, { name })}
                />,
                <FieldRow
                  key={`${command.id}-command`}
                  placeholder={m(msg`Shell command`)}
                  defaultValue={command.command}
                  multiline
                  onChange={(value) => update(command.id, { command: value })}
                />,
                <View
                  key={`${command.id}-icons`}
                  layout={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    gap: 8,
                    paddingLeft: 18,
                    paddingRight: 18,
                    paddingTop: 8,
                    paddingBottom: 8,
                  }}
                >
                  {DEVICE_COMMAND_ICONS.map((icon) => (
                    <Pressable key={icon} onPress={() => update(command.id, { icon })}>
                      <View
                        layout={{ padding: 10 }}
                        style={{
                          cornerRadius: 10,
                          ...(command.icon === icon ? { background: theme.splitSelection } : {}),
                        }}
                      >
                        <Icon name={ICONS[icon]} size={22} color={theme.icon} />
                      </View>
                    </Pressable>
                  ))}
                </View>,
                <ToggleRow
                  key={`${command.id}-confirm`}
                  title={m(msg`Ask before running`)}
                  value={command.confirm}
                  onChange={(confirm) => update(command.id, { confirm })}
                />,
                <ActionRow
                  key={`${command.id}-up`}
                  icon="arrow.up"
                  title={m(msg`Move up`)}
                  disabled={index === 0}
                  onPress={() => setDraft(reorderDeviceCommand(items, index, index - 1))}
                />,
                <ActionRow
                  key={`${command.id}-down`}
                  icon="arrow.down"
                  title={m(msg`Move down`)}
                  disabled={index === items.length - 1}
                  onPress={() => setDraft(reorderDeviceCommand(items, index, index + 1))}
                />,
                <ConfirmRow
                  key={`${command.id}-delete`}
                  icon="trash"
                  title={m(msg({ context: "verb, deletes a command" })`Delete`)}
                  confirmTitle={m(msg({ context: "verb, deletes a command" })`Delete`)}
                  destructive
                  onConfirm={() => setDraft(items.filter((item) => item.id !== command.id))}
                />,
              ]
            : [
                <GroupedRow
                  key={`${command.id}-row`}
                  icon={ICONS[command.icon]}
                  title={command.name}
                  subtitle={resultLabel(runs[command.id])}
                  {...(runs[command.id]
                    ? { chevron: true, onPress: () => setOutputId(runs[command.id]!.runId) }
                    : {})}
                />,
                command.confirm ? (
                  <ConfirmRow
                    key={`${command.id}-run`}
                    icon="play"
                    title={
                      runs[command.id]?.status === "running"
                        ? m(msg`Running…`)
                        : m(msg({ context: "verb, executes a shell command" })`Run`)
                    }
                    confirmTitle={m(msg`Run ${{ name: command.name }}?`)}
                    disabled={!ready || runs[command.id]?.status === "running"}
                    onConfirm={() => perform(() => runTermuxCommand(command.id))}
                  />
                ) : (
                  <ActionRow
                    key={`${command.id}-run`}
                    icon="play"
                    title={
                      runs[command.id]?.status === "running"
                        ? m(msg`Running…`)
                        : m(msg({ context: "verb, executes a shell command" })`Run`)
                    }
                    disabled={!ready || runs[command.id]?.status === "running"}
                    onPress={() => perform(() => runTermuxCommand(command.id))}
                  />
                ),
              ],
        )}
        {state === null ? null : editing ? (
          <ActionRow
            key="save"
            icon="checkmark"
            title={m(msg`Save commands`)}
            disabled={items.some((item) => !item.name.trim() || !item.command.trim())}
            onPress={save}
          />
        ) : (
          <ActionRow
            key="edit"
            icon="pencil"
            title={m(msg`Edit commands`)}
            onPress={startEditing}
          />
        )}
        {editing ? (
          <ActionRow
            key="add"
            icon="plus"
            title={m(msg`Add command`)}
            disabled={items.length >= DEVICE_COMMANDS_MAX_COUNT}
            onPress={() => setDraft([...items, createDeviceCommand(items)])}
          />
        ) : null}
        {editing ? (
          dirty ? (
            <ConfirmRow
              key="discard"
              icon="xmark.circle"
              title={m(msg`Discard changes`)}
              confirmTitle={m(msg`Discard command changes?`)}
              destructive
              onConfirm={() => {
                setDraft(null);
                setEditing(false);
              }}
            />
          ) : (
            <ActionRow
              key="discard"
              icon="xmark.circle"
              title={m(msg`Discard changes`)}
              onPress={() => {
                setDraft(null);
                setEditing(false);
              }}
            />
          )
        ) : null}
      </GroupedSection>
      {error ? (
        <Note key="error" tone="danger">
          {error}
        </Note>
      ) : null}
      {output ? (
        <GroupedSection key="output" title={output.commandName}>
          <TextBlock
            key="result"
            lines={[
              resultLabel(output),
              output.outputTruncated ? m(msg`Showing the latest output only.`) : null,
              output.output ||
                (output.status === "running"
                  ? m(
                      msg`Termux returns output when the command finishes. Closing T3 does not stop it.`,
                    )
                  : m(msg`No output.`)),
            ]}
          />
          {output.status === "running" ? (
            <ConfirmRow
              key="clear"
              icon="xmark.circle"
              title={m(msg`Clear waiting status`)}
              confirmTitle={m(
                msg`This does not stop the Termux command. Confirm it has stopped before running it again.`,
              )}
              onConfirm={() => perform(() => clearTermuxWaitingStatus(output.runId))}
            />
          ) : null}
          <ActionRow
            key="close"
            icon="xmark.circle"
            title={m(msg`Close output`)}
            onPress={() => setOutputId(null)}
          />
        </GroupedSection>
      ) : null}
    </SettingsPage>
  );
}
