import { useEffectEvent, useLayoutEffect, useState, type ComponentProps } from "react";

import { DiffCommentAnnotation } from "~/components/diffs/DiffCommentAnnotation";

import type { FileCommentInput } from "./forkFileCommentInput";

export function ForkFileCommentAnnotation({
  commentInput,
  onTextChange,
  ...props
}: ComponentProps<typeof DiffCommentAnnotation> & {
  readonly commentInput?: FileCommentInput | undefined;
}) {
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
