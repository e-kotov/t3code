import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { EnvironmentMachineKind } from "@t3tools/contracts/environment";
import { useGT } from "gt-react";
import { CheckIcon, FolderIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import type { SidebarProjectSnapshot } from "~/sidebarProjectGrouping";
import { useStableCallback } from "~/hooks/useStableCallback";
import { EnvironmentMachineIcon } from "../EnvironmentMachineIcon";
import { MachineGroupConnectionStatus } from "../MachineGroupConnectionStatus";
import { MachineGroupSlurmTime } from "../MachineGroupSlurmTime";
import { ComboboxItem } from "../ui/combobox";
import { SidebarFilterButton } from "./WorkingSidebarControls";
import {
  getProjectScopeItemNonSettledCount,
  ProjectScopeNonSettledBadge,
  type SidebarNonSettledCounts,
} from "./sidebarNonSettledCounts";

interface MachineItem {
  readonly kind: "machine";
  readonly value: string;
  readonly label: string;
  readonly environmentId: EnvironmentId | null;
}

export interface ForkScopeOptions {
  readonly machines: readonly MachineItem[];
  readonly machineByKey: ReadonlyMap<string, MachineItem>;
  readonly selectedMachineIds: readonly EnvironmentId[];
  readonly workingScope: ReactNode;
  readonly counts: SidebarNonSettledCounts;
  readonly onSet: (id: EnvironmentId | null) => void;
  readonly onToggle: (id: EnvironmentId) => void;
}

export function useForkScopePicker(
  input: Omit<ForkScopeOptions, "machineByKey">,
): ForkScopeOptions {
  return {
    ...input,
    machineByKey: new Map(input.machines.map((machine) => [machine.value, machine] as const)),
    onSet: useStableCallback(input.onSet),
    onToggle: useStableCallback(input.onToggle),
  };
}
/** Handle only machine keys, leaving Base UI's ordinary project selection path untouched. */
export function commitMachineScopeValue(
  scope: Pick<ForkScopeOptions, "machineByKey" | "onSet" | "onToggle">,
  key: string,
  eventDetails: { readonly event: Event; cancel(): void },
): boolean {
  const machine = scope.machineByKey.get(key);
  if (!machine) return false;
  if (
    machine.environmentId !== null &&
    eventDetails.event instanceof MouseEvent &&
    eventDetails.event.shiftKey
  ) {
    eventDetails.cancel();
    scope.onToggle(machine.environmentId);
  } else scope.onSet(machine.environmentId);
  return true;
}

/** Shift+Enter selects a real highlighted machine without committing or closing the picker. */
export function toggleHighlightedMachineScope(
  scope: Pick<ForkScopeOptions, "machineByKey" | "onToggle">,
  key: string | null | undefined,
  event: { preventDefault(): void },
): boolean {
  const machine = key ? scope.machineByKey.get(key) : undefined;
  if (!machine?.environmentId) return false;
  event.preventDefault();
  scope.onToggle(machine.environmentId);
  return true;
}

export function ProjectScopeRowIcon(props: {
  readonly isSelected: boolean;
  readonly children: ReactNode;
}) {
  return (
    <span className="relative flex shrink-0">
      {props.children}
      {props.isSelected ? (
        <span className="pointer-events-none absolute -right-1 -bottom-1 grid size-3 place-items-center rounded-full bg-primary ring-2 ring-popover">
          <CheckIcon className="size-2 text-primary-foreground" strokeWidth={4} aria-hidden />
        </span>
      ) : null}
    </span>
  );
}

export function ForkScopeFilterButton({
  scope,
  projects,
  ...triggerProps
}: {
  scope: ForkScopeOptions;
  projects: readonly SidebarProjectSnapshot[];
} & Omit<ComponentProps<typeof SidebarFilterButton>, "label" | "machineScoped" | "projectScoped">) {
  const gt = useGT();
  const labels = [
    ...scope.machines
      .filter(
        (machine) =>
          machine.environmentId !== null &&
          scope.selectedMachineIds.includes(machine.environmentId),
      )
      .map((machine) => machine.label),
    ...projects.map((project) => project.displayName),
  ].filter(Boolean);
  return (
    <SidebarFilterButton
      {...triggerProps}
      machineScoped={scope.selectedMachineIds.length > 0}
      projectScoped={projects.length > 0}
      label={gt`Filter threads by project or machine${{ value1: labels.length > 0 ? `: ${labels.join(", ")}` : "" }}`}
    />
  );
}

export function ForkScopeFolderIcon({
  scope,
  machineKinds,
}: {
  scope: ForkScopeOptions;
  machineKinds: ReadonlyMap<EnvironmentId, EnvironmentMachineKind>;
}) {
  const machine = scope.selectedMachineIds.length === 1 ? scope.selectedMachineIds[0] : undefined;
  return machine ? (
    <EnvironmentMachineIcon kind={machineKinds.get(machine) ?? "server"} className="size-4" />
  ) : (
    <FolderIcon className="size-4" />
  );
}

export function ForkScopeHeading({ kind }: { kind: "machine" | "project" }) {
  const gt = useGT();
  return (
    <div className="px-2 pt-2 pb-1 text-xs font-medium text-muted-foreground" aria-hidden>
      {kind === "machine" ? gt`Machines` : gt`Projects`}
    </div>
  );
}

export function ForkScopeMachineRow({
  machine,
  index,
  size,
  heading,
  scope,
  machineKinds,
}: {
  machine: MachineItem;
  index: number;
  size: number;
  heading: boolean;
  scope: ForkScopeOptions;
  machineKinds: ReadonlyMap<EnvironmentId, EnvironmentMachineKind>;
}) {
  const id = machine.environmentId;
  const isSelected =
    id === null ? scope.selectedMachineIds.length === 0 : scope.selectedMachineIds.includes(id);
  return (
    <>
      {heading ? <ForkScopeHeading kind="machine" /> : null}
      <ComboboxItem
        hideIndicator
        value={machine.value}
        index={index}
        aria-posinset={index + 1}
        aria-setsize={size}
        aria-selected={isSelected}
        data-selected={undefined}
      >
        <ProjectScopeRowIcon isSelected={isSelected}>
          <EnvironmentMachineIcon
            kind={id === null ? "desktop" : (machineKinds.get(id) ?? "server")}
            className="size-4 shrink-0"
          />
        </ProjectScopeRowIcon>
        <span className="min-w-0 truncate text-sm">{machine.label}</span>
        {id !== null ? <MachineGroupConnectionStatus environmentId={id} /> : null}
        {id !== null ? (
          <MachineGroupSlurmTime environmentId={id} className="ml-0 text-muted-foreground" />
        ) : null}
        <ProjectScopeNonSettledBadge
          count={getProjectScopeItemNonSettledCount(machine, scope.counts)}
        />
        <span className="ml-auto size-7 shrink-0 sm:size-6" />
      </ComboboxItem>
    </>
  );
}
