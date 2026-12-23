import { EnvironmentId } from "@t3tools/contracts";
import { fileDisplayName, workspaceRelativeFilePath } from "@t3tools/shared/path";
import {
  formatMachineFileReference,
  type MachineFileReference,
} from "@t3tools/shared/forkMachineFileReference";
import { useGT } from "gt-react";

import { dispatchCommandPalette, isCommandPaletteMounted } from "../../commandPaletteStore";
import { useActiveProjectTarget } from "../../hooks/useActiveProjectTarget";
import { useCopyToClipboard } from "../../hooks/useCopyToClipboard";
import { useEnvironmentConnected, useEnvironmentLabel } from "../../state/environments";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";

export function ForkMachineFileReferenceView(props: {
  readonly reference: MachineFileReference;
  readonly label: string | null;
  readonly connected: boolean;
  readonly active: { readonly environmentId: string; readonly cwd: string } | null;
  readonly copied: boolean;
  readonly onCopy: (path: string) => void;
  readonly onOpenPicker: () => void;
}) {
  const gt = useGT();
  const { reference, label, connected, active } = props;
  const position =
    reference.line === undefined
      ? ""
      : `:${reference.line}${reference.column !== undefined ? `:${reference.column}` : ""}${reference.endLine !== undefined ? `-${reference.endLine}` : ""}`;
  const canBrowse =
    Boolean(label) &&
    connected &&
    active?.environmentId === reference.environmentId &&
    workspaceRelativeFilePath(reference.path, active.cwd) !== null;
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
      {canBrowse ? (
        <button
          type="button"
          className="underline"
          onClick={props.onOpenPicker}
        >{gt`File picker`}</button>
      ) : connected ? (
        <span className="text-muted-foreground">
          {gt`Choose a project`} · {machine}
        </span>
      ) : null}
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
  const active = useActiveProjectTarget();
  const { copyToClipboard, isCopied } = useCopyToClipboard<void>();
  return (
    <ForkMachineFileReferenceView
      reference={reference}
      label={label}
      connected={connected}
      active={active}
      copied={isCopied}
      onCopy={(path) => copyToClipboard(path, undefined)}
      onOpenPicker={() => {
        if (isCommandPaletteMounted())
          dispatchCommandPalette({ _tag: "ToggleMode", mode: "files" });
      }}
    />
  );
}
