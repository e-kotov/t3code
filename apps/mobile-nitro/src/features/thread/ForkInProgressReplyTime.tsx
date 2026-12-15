import { useAtomValue } from "@effect/atom-react";
import {
  createForkLiveReplyUpdatedAtAtoms,
  forkShowsInProgressReplyTimestamp,
} from "@t3tools/client-runtime/state/fork-in-progress-reply-timestamp";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { formatMessageTimestamp } from "@t3tools/shared/messageTimestamp";
import { Atom } from "effect/reactivity";
import { Text, View } from "nitro-ui-renderer";

import { environmentThreadDetails } from "../../state/threads.ts";
import { useTheme } from "../../ui/theme.ts";

const noLiveUpdatedAt = Atom.make<string | null>(null);
// Timeline rows hold a streaming reply's updatedAt, so read the live item like its text.
const liveReplyUpdatedAtAtom = createForkLiveReplyUpdatedAtAtoms(
  environmentThreadDetails.visibleTurnItemsAtom,
);
const TIME_LAYOUT = { flexDirection: "row", alignItems: "center" } as const;

export function forkInProgressReplyTimeRow(
  message: { readonly id: string; readonly role: string; readonly runId: string | null } | null,
  latestReplyIds: ReadonlySet<string>,
  unsettledRunId: string | null,
): boolean {
  return (
    message !== null &&
    forkShowsInProgressReplyTimestamp({
      role: message.role,
      isLatestReply: latestReplyIds.has(message.id),
      runId: message.runId,
      unsettledRunId,
    })
  );
}

export function ForkInProgressReplyTime(props: {
  readonly threadRef: ScopedThreadRef;
  readonly message: {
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
  return (
    <View layout={TIME_LAYOUT}>
      <Text fontSize={12} fontWeight="medium" color={theme.secondary}>
        {formatMessageTimestamp(liveUpdatedAt ?? props.message.updatedAt)}
      </Text>
    </View>
  );
}
