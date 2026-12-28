import { RegistryContext, useAtomValue } from "@effect/atom-react";
import { threadScheduledTaskView } from "@t3tools/client-runtime/scheduled-task-search";
import { createEnvironmentRpcSubscriptionAtomFamily } from "@t3tools/client-runtime/state/runtime";
import { AuthOrchestrationReadScope } from "@t3tools/contracts/auth";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { WS_METHODS } from "@t3tools/contracts/rpc";
import type { ScheduledTaskListResult } from "@t3tools/contracts/scheduledTask";
import { T3UIKit } from "app-t3uikit";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Atom from "effect/reactivity/Atom";
import { msg } from "gt-i18n";
import { renderRoot, ViewController } from "nitro-ui-renderer";
import { useEffect, useState } from "react";

import { connectionAtomRuntime } from "../../connection/runtime.ts";
import { m as mNow, type MessageResolver, useMessages } from "../../i18n/messages.ts";
import { openScheduledTask } from "../../navigation/rootNavigation.ts";
import { environmentPresentations } from "../../state/environments.ts";
import { appAtomRegistry } from "../../state/registry.ts";
import {
  readEnvironmentScope,
  useEnvironmentScope,
  useEnvironmentScopeDenied,
} from "../../state/server.ts";
import { GroupedRow, GroupedSection } from "../../ui/Grouped.tsx";
import { ScrollPage } from "../../ui/ScrollPage.tsx";
import { alert } from "../../ui/uikit.ts";
import { TextBlock } from "../settings/controls.tsx";
import { readScheduledTaskEditorSession } from "../settings/scheduledTaskDraft.ts";
import { formatNextScheduledTaskRun } from "../settings/scheduledTaskForm.ts";

const threadTasksLive = createEnvironmentRpcSubscriptionAtomFamily(connectionAtomRuntime, {
  label: "fork:thread-scheduled-tasks",
  tag: WS_METHODS.scheduledTasksSubscribe,
  idleTtlMs: 0,
});

const targetAtom = Atom.make<ScopedThreadRef | null>(null).pipe(Atom.keepAlive);
const emptyTasksAtom = Atom.make(AsyncResult.initial<ScheduledTaskListResult>());
let native: T3UIKit | undefined;
let sheet: ViewController | undefined;
let presented = false;
const uikit = () => (native ??= new T3UIKit());

function Content() {
  const target = useAtomValue(targetAtom);
  return target === null ? null : <ThreadScheduledTasks target={target} />;
}

function ThreadScheduledTasks({ target }: { readonly target: ScopedThreadRef }) {
  const m = useMessages();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const { environmentId } = target;
  const connected = useAtomValue(
    environmentPresentations.connectionAtom(environmentId),
    (connection) => connection?.phase === "connected",
  );
  const canRead = useEnvironmentScope(environmentId, AuthOrchestrationReadScope);
  const denied = useEnvironmentScopeDenied(environmentId, AuthOrchestrationReadScope);
  const result = useAtomValue(
    connected && canRead && !denied
      ? threadTasksLive({ environmentId, input: {} })
      : emptyTasksAtom,
  );
  const view = threadScheduledTaskView({
    target,
    sourceEnvironmentId: environmentId,
    connected,
    canRead,
    denied,
    failed: result._tag === "Failure",
    tasks: AsyncResult.isSuccess(result) && !result.waiting ? result.value.tasks : null,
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
  return (
    <ScrollPage paddingHorizontal={16} paddingTop={10} paddingBottom={24}>
      <GroupedSection>
        {status !== null ? <TextBlock lines={[status]} /> : null}
        {view.tasks.map((task) => (
          <GroupedRow
            key={task.id}
            icon="calendar.badge.clock"
            title={task.title}
            chevron
            subtitleLines={0}
            subtitle={[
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
            onPress={() => {
              if (appAtomRegistry.get(targetAtom) !== target) return;
              if (
                !readEnvironmentScope(environmentId, AuthOrchestrationReadScope) ||
                appAtomRegistry.get(environmentPresentations.connectionAtom(environmentId))
                  ?.phase !== "connected"
              )
                return;
              const latest = appAtomRegistry.get(threadTasksLive({ environmentId, input: {} }));
              if (
                !AsyncResult.isSuccess(latest) ||
                latest.waiting ||
                !latest.value.tasks.some(
                  (candidate) =>
                    candidate.id === task.id &&
                    candidate.threadId === target.threadId &&
                    candidate.threadMode !== "new_thread",
                )
              )
                return;
              if (readScheduledTaskEditorSession() !== null) {
                alert(m(msg("Scheduled tasks")), m(msg("This action is unavailable.")));
                return;
              }
              closeThreadScheduledTasksFor(target);
              openScheduledTask(environmentId, task.id);
            }}
          />
        ))}
      </GroupedSection>
    </ScrollPage>
  );
}

export function threadScheduledTasksTitleMenu(
  target: ScopedThreadRef,
  title: string,
  resolve: MessageResolver,
) {
  const item = {
    id: "forkThreadScheduledTasks",
    title: resolve(msg("Scheduled tasks")),
    group: "thread",
    on: false,
  };
  return {
    items: [item],
    onSelect: (id: string) => {
      if (id === item.id) openThreadScheduledTasks(target, title);
    },
  };
}

export function closeThreadScheduledTasksFor(target: ScopedThreadRef): void {
  const current = appAtomRegistry.get(targetAtom);
  if (current?.environmentId !== target.environmentId || current.threadId !== target.threadId)
    return;
  appAtomRegistry.set(targetAtom, null);
  uikit().dismissSheet();
}

function openThreadScheduledTasks(target: ScopedThreadRef, title: string): void {
  if (presented || appAtomRegistry.get(targetAtom) !== null) return;
  appAtomRegistry.set(targetAtom, target);
  if (sheet === undefined) {
    sheet = new ViewController();
    renderRoot(
      <RegistryContext.Provider value={appAtomRegistry}>
        <Content />
      </RegistryContext.Provider>,
      sheet,
    );
  }
  presented = true;
  uikit().presentSheet(
    sheet,
    [mNow(msg("Scheduled tasks")), title].filter(Boolean).join(" · "),
    "",
    () => {},
    () => {
      presented = false;
      if (appAtomRegistry.get(targetAtom) === target) appAtomRegistry.set(targetAtom, null);
    },
  );
}
