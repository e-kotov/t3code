import { useAtomValue } from "@effect/atom-react";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { threadErrorText } from "@t3tools/client-runtime/state/threads";
import { useMessages } from "gt-react-native";
import { useMemo } from "react";
import { assistantCitationSourceReadiness } from "../../lib/assistantCitationMessage";
import { environmentThreadDetails } from "../../state/threads";
import { useRemoteEnvironmentRuntime } from "../../state/use-remote-environment-registry";
import { AssistantCitationSynchronization } from "./AssistantCitationSynchronization";
import { ThreadFeed as BaseThreadFeed, type ThreadFeedProps } from "./ThreadFeed";

export type { ThreadFeedHistoryControls } from "./ThreadFeed";

export function ThreadFeed(props: ThreadFeedProps) {
  const m = useMessages();
  const ref = scopeThreadRef(props.environmentId, props.threadId);
  const status = useAtomValue(environmentThreadDetails.statusAtom(ref));
  const error = useAtomValue(environmentThreadDetails.errorAtom(ref));
  const runtime = useRemoteEnvironmentRuntime(props.environmentId);
  const synchronization = useMemo(
    () =>
      assistantCitationSourceReadiness(
        status,
        runtime?.connectionState,
        error === null ? null : threadErrorText(error, m),
        m,
      ),
    [status, runtime?.connectionState, error, m],
  );
  return (
    <AssistantCitationSynchronization value={synchronization}>
      <BaseThreadFeed {...props} />
    </AssistantCitationSynchronization>
  );
}
