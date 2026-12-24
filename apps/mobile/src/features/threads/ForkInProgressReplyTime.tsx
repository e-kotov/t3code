import { useAtomValue } from "@effect/atom-react";
import {
  createForkReplyTimingAtoms,
  formatForkReplyTiming,
  forkReplyTimingDescription,
} from "@t3tools/client-runtime/state/fork-in-progress-reply-timestamp";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { OrchestrationV2ProjectedTurnItem } from "@t3tools/contracts/orchestrationV2";
import { useMessages } from "gt-react-native";
import { environmentThreadDetails } from "../../state/threads";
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

const replyTimingAtom = createForkReplyTimingAtoms(
  environmentThreadDetails.quietThreadAtom,
  environmentThreadDetails.historyAtom,
);

export function ForkSettledReplyTime(props: {
  readonly message: {
    readonly updatedAt: string;
    readonly projectedItem?: OrchestrationV2ProjectedTurnItem | undefined;
  };
  readonly feed: {
    readonly detailRef: ScopedThreadRef | null;
    readonly formatMessageTime: (input: string) => string;
  };
}) {
  const m = useMessages();
  const timing = useAtomValue(replyTimingAtom(props.feed.detailRef, props.message.projectedItem));
  const text =
    props.feed.formatMessageTime(props.message.updatedAt) + formatForkReplyTiming(timing, m);
  const description = forkReplyTimingDescription(timing, m);
  return (
    <Text
      className="max-w-full shrink-0 font-t3-medium text-xs tabular-nums text-foreground-secondary"
      accessibilityLabel={description ? `${text}. ${description}` : text}
    >
      {text}
    </Text>
  );
}
