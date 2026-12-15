import { useMessages } from "gt-react";
import { useGT } from "gt-react";
import { CheckIcon, CopyIcon, RemoveFormattingIcon } from "lucide-react";
import { createContext, memo, use, useRef, type ComponentProps } from "react";

import { useCopyToClipboard } from "~/hooks/useCopyToClipboard";

import {
  ANCHORED_COPY_TOAST_TIMEOUT_MS,
  showAnchoredCopyErrorToast,
} from "../ui/anchoredCopyToast";
import { Button } from "../ui/button";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import {
  markdownToClipboardHtml,
  markdownToPlainText,
  serializeBlockquoteForCopy,
} from "./forkPlainTextCopy";

const InsideBlockquoteContext = createContext(false);

interface RichCopyPayload {
  readonly text: string;
  readonly html: string;
}

const ForkCopyButtonPair = memo(function ForkCopyButtonPair({
  getRichPayload,
  getPlainText,
  copyLabel,
  plainCopyLabel,
  size = "icon-micro",
}: {
  readonly getRichPayload: () => RichCopyPayload | null;
  readonly getPlainText: () => string | null;
  readonly copyLabel: string;
  readonly plainCopyLabel: string;
  readonly size?: "icon-micro" | "icon-xs" | "xs";
}) {
  const m = useMessages();
  const richRef = useRef<HTMLButtonElement>(null);
  const plainRef = useRef<HTMLButtonElement>(null);

  const richCopy = useCopyToClipboard<void>({
    onError: (error: Error) => showAnchoredCopyErrorToast(richRef, error, m),
    timeout: ANCHORED_COPY_TOAST_TIMEOUT_MS,
  });
  const plainCopy = useCopyToClipboard<void>({
    onError: (error: Error) => showAnchoredCopyErrorToast(plainRef, error, m),
    timeout: ANCHORED_COPY_TOAST_TIMEOUT_MS,
  });

  const handleCopyRich = () => {
    const payload = getRichPayload();
    if (!payload?.text) return;
    richCopy.copyToClipboard(
      payload.text,
      undefined,
      payload.html ? { "text/html": payload.html } : undefined,
    );
  };

  const handleCopyPlain = () => {
    const plainText = getPlainText();
    if (!plainText) return;
    plainCopy.copyToClipboard(plainText, undefined, undefined);
  };

  return (
    <span className="inline-flex items-center gap-0.5 rounded-md border border-border/60 p-px">
      <SharedTooltipTrigger
        render={
          <Button
            aria-label={copyLabel}
            disabled={richCopy.isCopied}
            onClick={handleCopyRich}
            ref={richRef}
            type="button"
            size={size}
            variant="ghost-muted"
          />
        }
        label={
          <>
            <p>{copyLabel}</p>
          </>
        }
      >
        {richCopy.isCopied ? (
          <CheckIcon className="size-3 text-primary" />
        ) : (
          <CopyIcon className="size-3" />
        )}
      </SharedTooltipTrigger>
      <SharedTooltipTrigger
        render={
          <Button
            aria-label={plainCopyLabel}
            disabled={plainCopy.isCopied}
            onClick={handleCopyPlain}
            ref={plainRef}
            type="button"
            size={size}
            variant="ghost-muted"
          />
        }
        label={
          <>
            <p>{plainCopyLabel}</p>
          </>
        }
      >
        {plainCopy.isCopied ? (
          <CheckIcon className="size-3 text-primary" />
        ) : (
          <RemoveFormattingIcon className="size-3" />
        )}
      </SharedTooltipTrigger>
    </span>
  );
});

export const ForkAssistantCopyButtons = memo(function ForkAssistantCopyButtons({
  text,
}: {
  readonly text: string;
}) {
  const gt = useGT();
  const copyLabel = gt`Copy message`;
  const plainCopyLabel = gt`Copy as plain text`;

  return (
    <ForkCopyButtonPair
      getRichPayload={() => (text ? { text, html: markdownToClipboardHtml(text) } : null)}
      getPlainText={() => (text ? markdownToPlainText(text) : null)}
      copyLabel={copyLabel}
      plainCopyLabel={plainCopyLabel}
      size="icon-micro"
    />
  );
});

export function ForkMarkdownBlockquote({ children, ...props }: ComponentProps<"blockquote">) {
  const gt = useGT();
  const insideBlockquote = use(InsideBlockquoteContext);
  const blockquoteRef = useRef<HTMLQuoteElement>(null);

  if (insideBlockquote) {
    return <blockquote {...props}>{children}</blockquote>;
  }

  const copyLabel = gt`Copy quote`;
  const plainCopyLabel = gt`Copy quote as plain text`;

  return (
    <div className="group/blockquote" data-fork-quote="">
      <blockquote ref={blockquoteRef} {...props}>
        <InsideBlockquoteContext value={true}>{children}</InsideBlockquoteContext>
      </blockquote>
      <div
        data-thread-find-ignore="true"
        className="mt-0.5 -mx-1 flex items-center justify-end select-none opacity-0 transition-opacity duration-150 pointer-coarse:opacity-100 focus-within:opacity-100 group-hover/blockquote:opacity-100"
      >
        <ForkCopyButtonPair
          getRichPayload={() => {
            const element = blockquoteRef.current;
            if (!element) return null;
            const payload = serializeBlockquoteForCopy(element);
            return payload ? { text: payload.markdown, html: payload.html } : null;
          }}
          getPlainText={() => {
            const element = blockquoteRef.current;
            if (!element) return null;
            return serializeBlockquoteForCopy(element)?.plainText ?? null;
          }}
          copyLabel={copyLabel}
          plainCopyLabel={plainCopyLabel}
          size="icon-micro"
        />
      </div>
    </div>
  );
}
