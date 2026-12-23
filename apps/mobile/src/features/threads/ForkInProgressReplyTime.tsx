import { AppText as Text } from "../../components/ui/AppText";

export { forkInProgressReplyId } from "@t3tools/client-runtime/state/fork-in-progress-reply-timestamp";

export function ForkInProgressReplyTime(props: {
  readonly message: { readonly id: string; readonly updatedAt: string };
  readonly feed: {
    readonly inProgressReplyId: string | null;
    readonly formatMessageTime: (input: string) => string;
  };
}) {
  if (props.message.id !== props.feed.inProgressReplyId) return null;
  return (
    <Text className="mt-1 font-t3-medium text-xs tabular-nums text-foreground-secondary">
      {props.feed.formatMessageTime(props.message.updatedAt)}
    </Text>
  );
}
