import { T, useGT } from "gt-react";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { resolveEnvironmentMachineKind } from "@t3tools/contracts/server";
import { BotIcon, CircleDashedIcon } from "lucide-react";

import { useEnvironmentPresentation } from "~/state/presentation";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { EnvironmentMachineIcon } from "./EnvironmentMachineIcon";

export function ThreadMachineLabel(props: {
  readonly environmentId: EnvironmentId;
  readonly shell: Pick<EnvironmentThreadShell, "lineage"> | null;
}) {
  const gt = useGT();
  const { presentation: environment } = useEnvironmentPresentation(props.environmentId);
  const label = environment?.entry.target.label.trim() || gt`Unknown machine`;
  return (
    <>
      <span className="inline-flex min-w-0 items-center gap-[0.2em] rounded-sm px-0.5 [:is(button:enabled,a):hover>&]:bg-foreground/10">
        {environment ? (
          <EnvironmentMachineIcon kind={resolveEnvironmentMachineKind(environment.serverConfig)} />
        ) : (
          <CircleDashedIcon />
        )}
        <span className="max-w-32 shrink-0 self-baseline truncate [:is(button:enabled,a):hover_&]:underline">
          {label}
        </span>
      </span>
      <span className="shrink-0 self-baseline"> · </span>
      {props.shell?.lineage?.relationshipToParent === "subagent" ? (
        <span className="inline-flex shrink-0 items-center gap-0.5 self-baseline text-muted-foreground">
          <BotIcon aria-hidden="true" />
          <span>
            <T>Subagent</T>
          </span>
        </span>
      ) : null}
    </>
  );
}

// An unknown machine keeps upstream's exact link name, which upstream tests assert.
export function useThreadLinkName(environmentId: EnvironmentId, title: string) {
  const gt = useGT();
  const { presentation } = useEnvironmentPresentation(environmentId);
  const label = presentation?.entry.target.label.trim();
  return label ? { "aria-label": gt`Thread, ${{ title }}, on ${{ label }}` } : {};
}

export function ThreadMachineDetails(props: { readonly environmentId: EnvironmentId }) {
  const gt = useGT();
  const { presentation: environment } = useEnvironmentPresentation(props.environmentId);
  const label = environment?.entry.target.label.trim();
  return (
    <div>
      <div>{label || gt`Unknown machine`}</div>
      {!label ? <div className="font-mono">{props.environmentId}</div> : null}
    </div>
  );
}
