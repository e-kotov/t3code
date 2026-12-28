import { useIsFocused, useNavigation } from "@react-navigation/native";
import { threadScheduledTaskView } from "@t3tools/client-runtime/scheduled-task-search";
import { createEnvironmentRpcSubscriptionAtomFamily } from "@t3tools/client-runtime/state/runtime";
import { AuthOrchestrationReadScope } from "@t3tools/contracts/auth";
import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { WS_METHODS } from "@t3tools/contracts/rpc";
import type { ScheduledTask } from "@t3tools/contracts/scheduledTask";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { msg, useMessages } from "gt-react-native";
import { use, useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppText as Text } from "../../components/ui/AppText";
import { SymbolView } from "../../components/ui/AppSymbol";
import type { AppBarMenuItem } from "../../components/ui/AppBar.types";
import * as Dialog from "../../components/ui/Dialog";
import { SheetHeader } from "../../components/ui/SheetHeader";
import { connectionAtomRuntime } from "../../connection/runtime";
import { NativeWorkspaceTabActivityContext } from "../../native/v5-workspace-context";
import { appAtomRegistry } from "../../state/atom-registry";
import { environmentPresentations, useEnvironmentPresentation } from "../../state/presentation";
import { useEnvironmentQuery } from "../../state/query";
import {
  readEnvironmentScope,
  useEnvironmentScope,
  useEnvironmentScopeDenied,
} from "../../state/session";
import {
  scheduledTaskEditorHasChanges,
  scheduledTaskEditorSessionAtom,
  startScheduledTaskEditor,
} from "../settings/scheduled-task-editor-state";
import { editDraft } from "../settings/scheduledTaskDraft";
import { formatNextScheduledTaskRun } from "../settings/scheduledTaskPresentation";
import { pushSettingsPage } from "../settings/settings-navigation";

const threadTasksLive = createEnvironmentRpcSubscriptionAtomFamily(connectionAtomRuntime, {
  label: "fork:thread-scheduled-tasks",
  tag: WS_METHODS.scheduledTasksSubscribe,
  idleTtlMs: 0,
});

export function useForkThreadScheduledTasksMenu(
  input: {
    readonly environmentId: EnvironmentId | string;
    readonly threadId: ThreadId | string;
    readonly hasThread?: boolean;
  },
  draft: boolean | undefined,
  title: string,
) {
  const m = useMessages();
  const focused = useIsFocused();
  const tabActive = use(NativeWorkspaceTabActivityContext)?.active ?? true;
  const [open, setOpen] = useState<ScopedThreadRef | null>(null);
  const target =
    draft || input.hasThread === false || !input.environmentId || !input.threadId
      ? null
      : {
          environmentId: EnvironmentId.make(String(input.environmentId)),
          threadId: ThreadId.make(String(input.threadId)),
        };
  const visible =
    focused &&
    tabActive &&
    open !== null &&
    target?.environmentId === open.environmentId &&
    target.threadId === open.threadId;
  if (open !== null && !visible) setOpen(null);
  const item: AppBarMenuItem | null =
    target === null
      ? null
      : {
          id: "forkThreadScheduledTasks",
          title: m(msg("Scheduled tasks")),
          icon: "calendar.badge.clock",
          onPress: () => setOpen(target),
        };
  return {
    target,
    item,
    sheet: visible ? (
      <ThreadScheduledTasks target={open} title={title} onClose={() => setOpen(null)} />
    ) : null,
  };
}

function ThreadScheduledTasks(props: {
  readonly target: ScopedThreadRef;
  readonly title: string;
  readonly onClose: () => void;
}) {
  const m = useMessages();
  const [now, setNow] = useState(Date.now);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the visible sheet follows a wall-clock timer until it closes
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const navigation = useNavigation();
  const { environmentId } = props.target;
  const { presentation } = useEnvironmentPresentation(environmentId);
  const connected = presentation?.connection.phase === "connected";
  const canRead = useEnvironmentScope(environmentId, AuthOrchestrationReadScope);
  const denied = useEnvironmentScopeDenied(environmentId, AuthOrchestrationReadScope);
  const query = useEnvironmentQuery(
    connected && canRead && !denied ? threadTasksLive({ environmentId, input: {} }) : null,
  );
  const view = threadScheduledTaskView({
    target: props.target,
    sourceEnvironmentId: environmentId,
    connected,
    canRead,
    denied,
    failed: query.error !== null,
    tasks: query.successResult?.value.tasks ?? null,
  });
  const status =
    view.status === "offline"
      ? m(msg("Not connected"))
      : view.status === "denied"
        ? m(msg("This action is unavailable."))
        : view.status === "error"
          ? m(msg("Could not load scheduled tasks."))
          : view.status === "loading"
            ? m(msg("Loading tasks…"))
            : view.status === "empty"
              ? m(msg("No scheduled tasks yet."))
              : null;

  const edit = (task: ScheduledTask) => {
    if (
      !readEnvironmentScope(environmentId, AuthOrchestrationReadScope) ||
      appAtomRegistry.get(environmentPresentations.connectionAtom(environmentId))?.phase !==
        "connected"
    )
      return;
    const latest = appAtomRegistry.get(threadTasksLive({ environmentId, input: {} }));
    if (!AsyncResult.isSuccess(latest) || latest.waiting) return;
    const currentTask = latest.value.tasks.find(
      (candidate) =>
        candidate.id === task.id &&
        candidate.threadId === props.target.threadId &&
        candidate.threadMode !== "new_thread",
    );
    if (!currentTask) return;
    const session = appAtomRegistry.get(scheduledTaskEditorSessionAtom);
    if (
      session?.saving ||
      (session && scheduledTaskEditorHasChanges(session.initial, session.current))
    ) {
      Dialog.alert(
        m(msg("Scheduled tasks")),
        session?.saving
          ? m(msg("Wait for the task to finish saving before leaving."))
          : m(msg("This action is unavailable.")),
      );
      return;
    }
    startScheduledTaskEditor({
      environmentId,
      environmentLabel: presentation?.entry.target.label ?? String(environmentId),
      draft: editDraft(currentTask),
    });
    props.onClose();
    pushSettingsPage(navigation, "SettingsScheduledTaskEdit");
  };
  return (
    <Modal animationType="slide" presentationStyle="pageSheet" onRequestClose={props.onClose}>
      <SafeAreaView className="flex-1 bg-screen">
        <SheetHeader
          presentation="inline"
          title={m(msg("Scheduled tasks"))}
          subtitle={props.title}
          onClose={props.onClose}
        />
        <ScrollView className="flex-1" contentContainerClassName="gap-1 px-5 py-4">
          {status !== null ? <Text className="p-3 text-foreground-muted">{status}</Text> : null}
          {view.tasks.map((task) => (
            <Pressable
              key={task.id}
              accessibilityRole="button"
              className="min-h-14 flex-row items-center gap-3 rounded-xl bg-sheet-solid px-4 py-3"
              onPress={() => edit(task)}
            >
              <View className="min-w-0 flex-1 gap-1">
                <Text textRole="body" className="text-foreground">
                  {task.title}
                </Text>
                <Text className="text-sm text-foreground-muted">
                  {[
                    m(task.enabled ? msg("Enabled") : msg("Paused")),
                    task.enabled
                      ? task.nextRunAt
                        ? formatNextScheduledTaskRun(task.nextRunAt, now, m)
                        : m(
                            task.schedule.type === "webhook"
                              ? msg("On webhook")
                              : msg("Next run unavailable"),
                          )
                      : null,
                    task.blockedByPolicy,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
              </View>
              <SymbolView
                name="chevron.right"
                size={14}
                tintColorClassName="accent-chevron"
                type="monochrome"
              />
            </Pressable>
          ))}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
