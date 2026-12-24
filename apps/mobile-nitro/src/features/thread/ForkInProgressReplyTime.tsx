import { useAtomValue } from "@effect/atom-react";
import {
  createForkInProgressReplyAtoms,
  createForkLiveReplyUpdatedAtAtoms,
  createForkReplyTimingAtoms,
  formatForkReplyTiming,
} from "@t3tools/client-runtime/state/fork-in-progress-reply-timestamp";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { OrchestrationV2ProjectedTurnItem } from "@t3tools/contracts/orchestrationV2";
import { formatMessageTimestamp } from "@t3tools/shared/messageTimestamp";
import * as Atom from "effect/reactivity/Atom";
import { Text, View } from "nitro-ui-renderer";

import { useMessages } from "../../i18n/messages.ts";
import { environmentThreadDetails } from "../../state/threads.ts";
import { useTheme } from "../../ui/theme.ts";

const noLiveUpdatedAt = Atom.make<string | null>(null);
// Rows of a running response may each carry the time; the live items decide which one does.
const inProgressReplyAtom = createForkInProgressReplyAtoms(
  environmentThreadDetails.visibleTurnItemsAtom,
);
// Timeline rows hold a streaming reply's updatedAt, so read the live item like its text.
const liveReplyUpdatedAtAtom = createForkLiveReplyUpdatedAtAtoms(
  environmentThreadDetails.visibleTurnItemsAtom,
);
const TIME_LAYOUT = { flexDirection: "row", alignItems: "center" } as const;

export function ForkInProgressReplyTime(props: {
  readonly threadRef: ScopedThreadRef;
  readonly message: {
    readonly runId: string | null;
    readonly streaming: boolean;
    readonly updatedAt: string;
    readonly projectedItem?: { readonly item: { readonly id: string } } | undefined;
  };
}) {
  const theme = useTheme();
  const itemId = props.message.projectedItem?.item.id;
  const liveUpdatedAt = useAtomValue(
    props.message.streaming && itemId !== undefined
      ? liveReplyUpdatedAtAtom(props.threadRef, itemId)
      : noLiveUpdatedAt,
  );
  const runId = props.message.runId;
  const shownItemId = useAtomValue(
    runId === null ? noLiveUpdatedAt : inProgressReplyAtom(props.threadRef, runId),
  );
  if (itemId === undefined || shownItemId !== itemId) return null;
  return (
    <View layout={TIME_LAYOUT}>
      <Text fontSize={12} fontWeight="medium" color={theme.secondary}>
        {formatMessageTimestamp(liveUpdatedAt ?? props.message.updatedAt)}
      </Text>
    </View>
  );
}

const replyTimingAtom = createForkReplyTimingAtoms(
  environmentThreadDetails.quietThreadAtom,
  environmentThreadDetails.historyAtom,
);

export function ForkSettledReplyTime(props: {
  readonly threadRef: ScopedThreadRef;
  readonly message: {
    readonly updatedAt: string;
    readonly projectedItem?: OrchestrationV2ProjectedTurnItem | undefined;
  };
}) {
  const theme = useTheme();
  const m = useMessages();
  const timing = useAtomValue(replyTimingAtom(props.threadRef, props.message.projectedItem));
  return (
    <Text
      fontSize={12}
      fontWeight="medium"
      color={theme.secondary}
      layout={{ flexShrink: 0, maxWidth: "100%" }}
    >
      {formatMessageTimestamp(props.message.updatedAt)}
      {formatForkReplyTiming(timing, m)}
    </Text>
  );
}
