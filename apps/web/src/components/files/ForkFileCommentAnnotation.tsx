import { useEffectEvent, useLayoutEffect, useState, type ComponentProps } from "react";

import { dismissChatOverlaysIn } from "~/components/chat/dismissChatOverlaysIn";
import { DiffCommentAnnotation } from "~/components/diffs/DiffCommentAnnotation";
import { useOwnerWindow } from "~/lib/ownerWindow";

import type { FileCommentInput } from "./forkFileCommentInput";

export function ForkFileCommentAnnotation({
  commentInput,
  onTextChange,
  onComment: submitComment,
  ...rest
}: ComponentProps<typeof DiffCommentAnnotation> & {
  readonly commentInput?: FileCommentInput | undefined;
}) {
  const view = useOwnerWindow();
  const props = {
    ...rest,
    // A file opened from the chat covers the composer that now holds the comment.
    onComment: (text: string) => {
      submitComment(text);
      dismissChatOverlaysIn(view);
    },
  };
  const [uncontrolledText, setUncontrolledText] = useState(commentInput?.text ?? props.text);
  const receiveInput = useEffectEvent((text: string) => {
    if (commentInput?.cancelled) props.onCancel();
    else (onTextChange ?? setUncontrolledText)(text);
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- hands off buffered typing as the textarea mounts
  useLayoutEffect(() => commentInput?.subscribe(receiveInput), [commentInput]);

  if (!commentInput)
    return <DiffCommentAnnotation {...props} {...(onTextChange && { onTextChange })} />;

  return (
    <DiffCommentAnnotation
      {...props}
      text={onTextChange ? props.text : uncontrolledText}
      onTextChange={onTextChange ?? setUncontrolledText}
    />
  );
}
