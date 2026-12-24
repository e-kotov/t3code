import { useAtom, useAtomValue } from "@effect/atom-react";
import {
  makeScheduledTaskSearchAtom,
  scheduledTaskSearchInputAtom,
} from "@t3tools/client-runtime/scheduled-task-search";
import { runAtomCommand } from "@t3tools/client-runtime/state/runtime";
import { AuthSettingsWriteScope } from "@t3tools/contracts/auth";
import { msg } from "gt-i18n";
import { TextInput, View } from "nitro-ui-renderer";
import { useState } from "react";

import { useMessages } from "../../i18n/messages.ts";
import { appAtomRegistry } from "../../state/registry.ts";
import { serverEnvironment, useEnvironmentScope } from "../../state/server.ts";
import { environmentProjects } from "../../state/threads.ts";
import { GroupedSection } from "../../ui/Grouped.tsx";
import { showAlert } from "../../ui/uikit.ts";
import { ToggleRow } from "./controls.tsx";
import type { SettingsTarget } from "./EnvironmentPicker.tsx";

const taskSearchAtom = makeScheduledTaskSearchAtom(environmentProjects.projectsAtom);

export function useForkScheduledTaskSearch() {
  return useAtomValue(taskSearchAtom);
}

export function ForkScheduledTaskSearch() {
  const m = useMessages();
  const [{ query, includePrompts }, setInput] = useAtom(scheduledTaskSearchInputAtom);
  return (
    <GroupedSection>
      <View layout={{ paddingLeft: 18, paddingRight: 18, paddingTop: 8, paddingBottom: 8 }}>
        <TextInput
          defaultValue={query}
          placeholder={m(msg("Search scheduled tasks"))}
          onTextChanged={({ text }) => setInput({ query: text, includePrompts })}
          layout={{ minHeight: 34 }}
        />
      </View>
      <ToggleRow
        title={m(msg("Search prompts too"))}
        value={includePrompts}
        onChange={(value) => setInput({ query, includePrompts: value })}
      />
    </GroupedSection>
  );
}

export function ForkScheduledTaskDestination({ target }: { readonly target: SettingsTarget }) {
  const m = useMessages();
  const canWrite = useEnvironmentScope(target.environmentId, AuthSettingsWriteScope);
  const [busy, setBusy] = useState(false);
  const current = target.serverConfig.settings.agentScheduledTasksUseCurrentThread;
  return (
    <ToggleRow
      title={m(msg("Use current thread for agent-created tasks"))}
      description={m(msg("Off starts each run in a new thread. Existing tasks are unchanged."))}
      value={current}
      disabled={!canWrite || busy}
      onChange={(value) => {
        setBusy(true);
        void runAtomCommand(appAtomRegistry, serverEnvironment.updateSettings, {
          environmentId: target.environmentId,
          input: { patch: { agentScheduledTasksUseCurrentThread: value } },
        })
          .then((result) => {
            if (result._tag === "Failure") {
              return showAlert(
                m(msg("Could not update task settings")),
                m(msg("Check that the server is connected and that you can edit its settings.")),
              );
            }
          })
          .finally(() => setBusy(false));
      }}
    />
  );
}
