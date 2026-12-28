import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import {
  threadTitleSnoozes,
  threadTitleActions,
  threadTitleDeadline,
} from "@t3tools/client-runtime/state/thread-list";
import { AuthOrchestrationReadScope, AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { msg } from "gt-i18n";
import { useEffect } from "react";
import { useIsFocused } from "../../lib/screenState.ts";
import {
  closeThreadScheduledTasksFor,
  threadScheduledTasksTitleMenu,
} from "./ForkThreadScheduledTasks.tsx";
import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import { forkThreadFindOpen } from "@t3tools/client-runtime/fork-mobile-thread-find";
import { useMessages } from "../../i18n/messages.ts";
import { appAtomRegistry } from "../../state/registry.ts";
import {
  serverEnvironment,
  useEnvironmentScope,
  useEnvironmentScopeDenied,
} from "../../state/server.ts";
import { useNowAfter, useThreadListNow } from "../../state/threadList.ts";
import { environmentThreadShells } from "../../state/threads.ts";
import { alert, chooseOption } from "../../ui/uikit.ts";
import * as Actions from "../home/threadListActions.ts";

export function useThreadTitleMenu(
  environmentId: EnvironmentId,
  thread: EnvironmentThreadShell | null,
) {
  const m = useMessages();
  const denied = useEnvironmentScopeDenied(environmentId, AuthOrchestrationOperateScope);
  const config = useAtomValue(serverEnvironment.configValueAtom(environmentId));
  const listNow = useThreadListNow(thread ? [thread] : []);
  const gateNow = useNowAfter(threadTitleDeadline(thread));
  const now = new Date(Math.max(Date.parse(listNow), gateNow)).toISOString();
  const focused = useIsFocused();
  const threadId = thread?.environmentId === environmentId ? thread.id : undefined;
  useEffect(() => {
    if (!focused || threadId === undefined) return;
    return () => closeThreadScheduledTasksFor({ environmentId, threadId });
  }, [focused, environmentId, threadId]);
  const tasks =
    focused && thread && threadId !== undefined
      ? threadScheduledTasksTitleMenu({ environmentId, threadId }, thread.title, m)
      : undefined;
  const canFind = useEnvironmentScope(environmentId, AuthOrchestrationReadScope);
  const find =
    focused &&
    thread &&
    thread.environmentId === environmentId &&
    canFind &&
    config?.threadFind === true
      ? { id: "find-in-thread", title: m(msg("Find in thread")), group: "thread", on: false }
      : undefined;
  const auxiliaryItems = [...(tasks?.items ?? []), ...(find ? [find] : [])];
  const auxiliarySelect = (id: string) => {
    if (find && thread && id === find.id) {
      forkThreadFindOpen.open(scopedThreadKey({ environmentId, threadId: thread.id }));
      return;
    }
    if (id === tasks?.items[0]?.id) return tasks?.onSelect(id);
  };
  const auxiliary =
    auxiliaryItems.length > 0 ? { items: auxiliaryItems, onSelect: auxiliarySelect } : undefined;
  if (!thread || denied || !config) return auxiliary;
  const menu = threadTitleActions(thread, now);
  if (!menu) return auxiliary;
  const pin = {
    id: menu.pin,
    title:
      menu.pin === "pinThread"
        ? m(msg({ context: "verb, thread action" })`Pin`)
        : m(msg({ context: "verb, thread action" })`Unpin`),
  };
  const primary = {
    id: menu.primary,
    title:
      menu.primary === "unsnoozeThread"
        ? m(msg("Wake thread"))
        : menu.primary === "unsettleThread"
          ? m(msg({ context: "verb, thread action" })`Un-settle`)
          : m(msg({ context: "verb, thread action" })`Settle`),
  };
  const snooze = { id: "snooze", title: m(msg("Snooze until")) };
  const items = menu.snooze ? [pin, snooze, primary] : [pin, primary];
  return {
    items: [
      ...items.map(({ id, title }) => ({ id, title, group: "thread", on: false })),
      ...auxiliaryItems,
    ],
    onSelect: async (id: string) => {
      if (auxiliaryItems.some((item) => item.id === id)) return auxiliarySelect(id);
      if (id === pin.id) return void Actions[pin.id](thread);
      if (id === primary.id) return void Actions[primary.id](thread);
      if (id !== snooze.id || !menu.snooze) return;
      const choices = threadTitleSnoozes(new Date(), config.settings.snoozePresets, m);
      const index = await chooseOption(snooze.title, [
        ...choices.map(({ title, subtitle }) => ({
          title: [title, subtitle].filter(Boolean).join(" · "),
          selected: false,
        })),
        { title: m(msg({ context: "custom snooze time" })`Custom…`), selected: false },
      ]);
      const preset = choices[index];
      const until = index === choices.length ? await Actions.chooseCustomSnooze() : preset?.pick();
      if (!until) {
        if (preset)
          alert(
            m(msg("Could not snooze thread")),
            m(msg("That snooze time has passed. Choose another time.")),
          );
        return;
      }
      // Another client can schedule recovery while the picker is open.
      const current = appAtomRegistry.get(
        environmentThreadShells.threadShellAtom({ environmentId, threadId: thread.id }),
      );
      const live = current && threadTitleActions(current, new Date().toISOString());
      if (!current || !live || live.primary === "unsnoozeThread") {
        alert(m(msg("Could not snooze thread")), m(msg("This action is unavailable.")));
        return;
      }
      await Actions.snoozeThread(current, until);
    },
  };
}
