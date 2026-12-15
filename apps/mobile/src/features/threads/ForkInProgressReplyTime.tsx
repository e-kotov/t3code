import { forkShowsInProgressReplyTimestamp } from "@t3tools/client-runtime/state/fork-in-progress-reply-timestamp";

import { AppText as Text } from "../../components/ui/AppText";

export function ForkInProgressReplyTime(props: {
  readonly message: {
    readonly role: string;
    readonly runId?: string | null;
    readonly updatedAt: string;
  };
  readonly isLatestReply: boolean;
  readonly unsettledRunId: string | null;
  readonly formatTime: (input: string) => string;
}) {
  const visible = forkShowsInProgressReplyTimestamp({
    role: props.message.role,
    isLatestReply: props.isLatestReply,
    runId: props.message.runId,
    unsettledRunId: props.unsettledRunId,
  });
  if (!visible) return null;
  return (
    <Text className="mt-1 font-t3-medium text-xs tabular-nums text-foreground-secondary">
      {props.formatTime(props.message.updatedAt)}
    </Text>
  );
}
