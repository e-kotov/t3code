import { EnvironmentId } from "@t3tools/contracts";
import { fileDisplayName } from "@t3tools/shared/path";
import {
  formatMachineFileReference,
  type MachineFileReference,
} from "@t3tools/shared/forkMachineFileReference";
import { useGT } from "gt-react";

import { useCopyToClipboard } from "../../hooks/useCopyToClipboard";
import { useEnvironmentConnected, useEnvironmentLabel } from "../../state/environments";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";

export function ForkMachineFileReferenceView(props: {
  readonly reference: MachineFileReference;
  readonly label: string | null;
  readonly connected: boolean;
  readonly copied: boolean;
  readonly onCopy: (path: string) => void;
}) {
  const gt = useGT();
  const { reference, label, connected } = props;
  const position =
    reference.line === undefined
      ? ""
      : `:${reference.line}${reference.column !== undefined ? `:${reference.column}` : ""}${reference.endLine !== undefined ? `-${reference.endLine}` : ""}`;
  const machine = label || gt`Unknown machine`;
  const href = formatMachineFileReference(reference);
  return (
    <span
      className="inline-flex max-w-full flex-wrap items-baseline gap-1"
      data-machine-file-reference=""
      data-markdown-copy={href ? `<${href}>` : undefined}
    >
      <SharedTooltipTrigger
        render={
          <span className="min-w-0 break-all font-mono">
            {label || reference.environmentId} · {fileDisplayName(reference.path)}
            {position}
          </span>
        }
        label={`${machine} (${reference.environmentId}): ${reference.path}${position}`}
      />
      {!label && <span className="text-muted-foreground">({gt`Unknown machine`})</span>}
      {!connected && <span className="text-muted-foreground">({gt`Not connected`})</span>}
      <button type="button" className="underline" onClick={() => props.onCopy(reference.path)}>
        {props.copied ? gt`Copied` : gt`Copy path`}
      </button>
    </span>
  );
}

export function ForkMachineFileReference({
  reference,
}: {
  readonly reference: MachineFileReference;
}) {
  const environmentId = EnvironmentId.make(reference.environmentId);
  const label = useEnvironmentLabel(environmentId);
  const connected = useEnvironmentConnected(environmentId);
  const { copyToClipboard, isCopied } = useCopyToClipboard<void>();
  return (
    <ForkMachineFileReferenceView
      reference={reference}
      label={label}
      connected={connected}
      copied={isCopied}
      onCopy={(path) => copyToClipboard(path, undefined)}
    />
  );
}
