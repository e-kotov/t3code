import { groupIconFallbacks } from "@t3tools/client-runtime/state/project-grouping";
import type {
  EnvironmentId,
  EnvironmentMachineKind,
  ResolvedKeybindingsConfig,
} from "@t3tools/contracts";
import { T, useGT } from "gt-react";
import { CheckIcon, FolderIcon, FolderPlusIcon, SettingsIcon } from "lucide-react";
import {
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  useReducer,
  useRef,
  Fragment,
  useState,
} from "react";

import { useOrderWhileOpen } from "~/hooks/useOrderWhileOpen";
import { useProjectPin } from "~/hooks/useProjectGroupUpdate";
import { shortcutLabelForCommand } from "~/keybindings";
import type { SidebarProjectSnapshot } from "~/sidebarProjectGrouping";
import { ProjectRowActions } from "../ProjectComboboxRow";
import { ProjectEnvironmentBadge } from "../ProjectEnvironmentBadge";
import { ProjectFavicon } from "../ProjectFavicon";
import { isProjectPinShortcut, ProjectPinButton } from "../ProjectPinButton";
import { ADD_PROJECT_SCOPE_ITEM_VALUE, reduceSidebarProjectScopeMenuState } from "../Sidebar.logic";
import { useVirtualizedCombobox, VirtualizedComboboxList } from "../VirtualizedComboboxList";
import { Button } from "../ui/button";
import {
  Combobox,
  ComboboxEmpty,
  ComboboxItem,
  ComboboxPopup,
  ComboboxSearchInput,
  ComboboxTrigger,
  useComboboxFilter,
} from "../ui/combobox";
import { TooltipScrollDismissArea } from "../ui/tooltip";
import { SidebarFilterButton } from "./WorkingSidebarControls";
import { EnvironmentMachineIcon } from "../EnvironmentMachineIcon";
import { MachineGroupConnectionStatus } from "../MachineGroupConnectionStatus";
import { MachineGroupSlurmTime } from "../MachineGroupSlurmTime";
import {
  getProjectScopeItemNonSettledCount,
  ProjectScopeNonSettledBadge,
  type SidebarNonSettledCounts,
} from "./sidebarNonSettledCounts";

function ProjectScopeRowIcon(props: {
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

function filterSidebarProjectScopeItems<TItem extends { readonly value: string }>(input: {
  items: readonly TItem[];
  query: string;
  matches: (item: TItem, query: string) => boolean;
}): readonly TItem[] {
  const query = input.query.trim();
  if (query.length === 0) return input.items;
  return input.items.filter(
    (item) =>
      item.value !== "all" &&
      item.value !== "all-machines" &&
      item.value !== ADD_PROJECT_SCOPE_ITEM_VALUE &&
      input.matches(item, query),
  );
}

type ScopeItem =
  | { readonly kind: "action" | "project"; readonly value: string; readonly label: string }
  | {
      readonly kind: "machine";
      readonly value: string;
      readonly label: string;
      readonly environmentId: EnvironmentId | null;
    };

function itemKey(item: ScopeItem) {
  return item.value;
}

interface ForkSidebarScopeMenuProps {
  readonly items: readonly ScopeItem[];
  readonly groups: readonly SidebarProjectSnapshot[];
  readonly scopedProjectGroups: readonly SidebarProjectSnapshot[];
  readonly projectScopeKeys: readonly string[];
  readonly environmentScopeIds: readonly EnvironmentId[];
  readonly showProjectEnvironments: boolean;
  readonly primaryEnvironmentId: EnvironmentId | null;
  readonly environmentMachineById: ReadonlyMap<EnvironmentId, EnvironmentMachineKind>;
  readonly keybindings: ResolvedKeybindingsConfig;
  readonly counts: SidebarNonSettledCounts;
  readonly workingScope: ReactNode;
  readonly onSetProjectScopeKeys: (keys: readonly string[]) => void;
  readonly onToggleProjectScopeKey: (key: string) => void;
  readonly onSetEnvironmentScope: (id: EnvironmentId | null) => void;
  readonly onToggleEnvironmentScope: (id: EnvironmentId) => void;
  readonly onOpenProjectSettings: (group: SidebarProjectSnapshot) => void;
  readonly onOpenAddProject: () => void;
}

/** Adapt the upstream virtualized picker to keep machine filters and Working counts. */
export function ForkSidebarScopeMenu({
  items,
  groups,
  scopedProjectGroups,
  projectScopeKeys,
  environmentScopeIds,
  showProjectEnvironments,
  primaryEnvironmentId,
  environmentMachineById,
  keybindings,
  counts: nonSettledCounts,
  workingScope,
  onSetProjectScopeKeys: setProjectScopeKeys,
  onToggleProjectScopeKey: toggleProjectScopeKey,
  onSetEnvironmentScope: setEnvironmentScopeId,
  onToggleEnvironmentScope: toggleEnvironmentScopeId,
  onOpenProjectSettings,
  onOpenAddProject: openAddProjectCommandPalette,
}: ForkSidebarScopeMenuProps) {
  const gt = useGT();
  const [projectScopeMenuState, dispatchProjectScopeMenu] = useReducer(
    reduceSidebarProjectScopeMenuState,
    { open: false, query: "" },
  );
  const [popupMounted, setPopupMounted] = useState(false);
  const hasPopupContent = projectScopeMenuState.open || popupMounted;
  const combobox = useVirtualizedCombobox();
  const projectScopeFilter = useComboboxFilter();
  const suppressNextScopeChangeRef = useRef(false);
  const { canPinProjectGroup: canPinProject, toggleProjectGroupPin } = useProjectPin();
  const projectScopeItems = useOrderWhileOpen(items, itemKey, hasPopupContent);
  const projectScopeKeysInOrder = projectScopeItems.map(itemKey);
  const itemByKey = new Map(projectScopeItems.map((item) => [item.value, item] as const));
  const projectGroupByScopeKey = hasPopupContent
    ? new Map(groups.map((project) => [project.projectKey, project] as const))
    : new Map<string, SidebarProjectSnapshot>();
  const chosenEnvironmentScopes = items.filter(
    (item) =>
      item.kind === "machine" &&
      item.environmentId !== null &&
      environmentScopeIds.includes(item.environmentId),
  );
  const environmentScopeId = environmentScopeIds.length === 1 ? environmentScopeIds[0]! : null;
  const selectedKey =
    projectScopeKeys.length === 1
      ? projectScopeKeys[0]!
      : projectScopeKeys.length > 1 || environmentScopeIds.length > 1
        ? null
        : environmentScopeId === null
          ? "all"
          : `machine:${environmentScopeId}`;
  const filteredProjectScopeItems = filterSidebarProjectScopeItems({
    items: projectScopeItems,
    query: projectScopeMenuState.query,
    matches: (item, query) =>
      projectScopeFilter.contains(item, query, (candidate) => candidate.label),
  });
  const filteredKeys = filteredProjectScopeItems.map(itemKey);
  const initialSelectedIndex = selectedKey === null ? -1 : filteredKeys.indexOf(selectedKey);
  const handleProjectSettings = (
    event: ReactMouseEvent<HTMLElement> | ReactKeyboardEvent<HTMLInputElement>,
    project: SidebarProjectSnapshot,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    suppressNextScopeChangeRef.current = true;
    combobox.clearHighlight();
    dispatchProjectScopeMenu({ type: "project-settings-opened" });
    onOpenProjectSettings(project);
  };
  return (
    <Combobox
      items={projectScopeKeysInOrder}
      filteredItems={filteredKeys}
      autoHighlight
      virtualized
      itemToStringLabel={(key) => itemByKey.get(key)?.label ?? key}
      open={projectScopeMenuState.open}
      onOpenChange={(open, eventDetails) => {
        if (eventDetails.isCanceled) return;
        if (open) {
          suppressNextScopeChangeRef.current = false;
          setPopupMounted(true);
        } else combobox.clearHighlight();
        dispatchProjectScopeMenu({ type: "open-changed", open });
      }}
      onOpenChangeComplete={(open) => {
        if (!open) setPopupMounted(false);
      }}
      onItemHighlighted={(key, details) =>
        combobox.onItemHighlighted(projectScopeMenuState.open, key, details)
      }
      value={selectedKey}
      onValueChange={(key, eventDetails) => {
        const item = key === null ? undefined : itemByKey.get(key);
        if (suppressNextScopeChangeRef.current) {
          suppressNextScopeChangeRef.current = false;
          return;
        }
        if (!item) return;
        if (item.kind === "action") {
          dispatchProjectScopeMenu({ type: "open-changed", open: false });
          openAddProjectCommandPalette();
        } else if (item.kind === "machine") {
          if (
            item.environmentId !== null &&
            eventDetails.event instanceof MouseEvent &&
            eventDetails.event.shiftKey
          ) {
            eventDetails.cancel();
            toggleEnvironmentScopeId(item.environmentId);
          } else {
            setEnvironmentScopeId(item.environmentId);
          }
        } else if (item.value === "all") {
          setProjectScopeKeys([]);
        } else if (eventDetails.event instanceof MouseEvent && eventDetails.event.shiftKey) {
          // Canceling skips Base UI's commit, which would freeze the search query, and its close.
          eventDetails.cancel();
          toggleProjectScopeKey(item.value);
        } else {
          setProjectScopeKeys([item.value]);
        }
      }}
    >
      <ComboboxTrigger
        render={
          <SidebarFilterButton
            machineScoped={environmentScopeIds.length > 0}
            projectScoped={scopedProjectGroups.length > 0}
            label={gt`Filter threads by project or machine${{
              value1:
                environmentScopeIds.length > 0 || scopedProjectGroups.length > 0
                  ? `: ${[
                      ...chosenEnvironmentScopes
                        .filter(
                          (item) =>
                            item.kind === "machine" &&
                            item.environmentId !== null &&
                            environmentScopeIds.includes(item.environmentId),
                        )
                        .map((item) => item.label),
                      ...scopedProjectGroups.map((project) => project.displayName),
                    ]
                      .filter(Boolean)
                      .join(", ")}`
                  : "",
            }}`}
          />
        }
      >
        {scopedProjectGroups.length > 1 ? (
          <span className="flex shrink-0">
            {scopedProjectGroups.slice(0, 2).map((project, index) => (
              <span
                key={project.projectKey}
                className={
                  index === 0 ? "flex" : "-ml-1 flex rounded-[25%] bg-sidebar ring-2 ring-sidebar"
                }
              >
                <ProjectFavicon
                  project={project}
                  fallbackProjects={groupIconFallbacks(project.memberProjects, project)}
                  className="size-3.5"
                />
              </span>
            ))}
          </span>
        ) : scopedProjectGroups[0] ? (
          <span className="flex shrink-0">
            <ProjectFavicon
              project={scopedProjectGroups[0]}
              fallbackProjects={groupIconFallbacks(
                scopedProjectGroups[0].memberProjects,
                scopedProjectGroups[0],
              )}
              className="size-4"
            />
          </span>
        ) : environmentScopeId !== null ? (
          <EnvironmentMachineIcon
            kind={environmentMachineById.get(environmentScopeId) ?? "server"}
            className="size-4"
          />
        ) : (
          <FolderIcon className="size-4" />
        )}
      </ComboboxTrigger>
      {/* Refocusing the trigger after a pointer close shows its focus ring and opens its tooltip. */}
      <ComboboxPopup
        align="start"
        collisionAvoidance={{ side: "flip", align: "shift" }}
        className="w-[min(18rem,var(--available-width))] overflow-hidden"
        finalFocus={(closeType) => closeType === "keyboard"}
        render={<TooltipScrollDismissArea holdPositionOnExit />}
      >
        <ComboboxSearchInput
          aria-label={gt`Search projects or machines`}
          placeholder={gt`Search filters...`}
          value={projectScopeMenuState.query}
          onKeyDown={(event) => {
            if (event.defaultPrevented || event.nativeEvent.isComposing || event.keyCode === 229) {
              return;
            }
            const scopeKey = combobox.getHighlightedKey();
            const project = scopeKey ? projectGroupByScopeKey.get(scopeKey) : null;
            // The thread pin shortcut pins the highlighted project here.
            if (project && canPinProject(project) && isProjectPinShortcut(event, keybindings)) {
              event.preventDefault();
              event.stopPropagation();
              toggleProjectGroupPin(project);
              return;
            }
            if (event.ctrlKey || event.altKey || event.metaKey) return;
            if (event.shiftKey && event.key === "Enter") {
              const machine = projectScopeItems.find(
                (item) => item.value === scopeKey && item.kind === "machine",
              );
              if (!project && !(machine?.kind === "machine" && machine.environmentId !== null))
                return;
              event.preventDefault();
              if (machine?.kind === "machine" && machine.environmentId !== null)
                toggleEnvironmentScopeId(machine.environmentId);
              else if (project) toggleProjectScopeKey(project.projectKey);
              return;
            }
            if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) {
              return;
            }
            if (project) handleProjectSettings(event, project);
          }}
          onChange={(event) =>
            dispatchProjectScopeMenu({
              type: "query-changed",
              query: event.target.value,
            })
          }
        />
        {workingScope}
        <ComboboxEmpty>
          <T>No matching projects or machines.</T>
        </ComboboxEmpty>
        <VirtualizedComboboxList
          items={filteredKeys}
          controller={combobox}
          initialSelectedIndex={initialSelectedIndex}
          searchQuery={projectScopeMenuState.query}
          aria-multiselectable
          extraData={{
            filteredProjectScopeItems,
            projectScopeKeys,
            environmentScopeIds,
            nonSettledCounts,
          }}
          renderItem={(key, index) => {
            const item = itemByKey.get(key);
            if (!item) return null;
            if (item.kind === "action") {
              return (
                <ComboboxItem
                  key={item.value}
                  hideIndicator
                  value={key}
                  index={index}
                  aria-posinset={index + 1}
                  aria-setsize={filteredKeys.length}
                >
                  <FolderPlusIcon className="size-4 shrink-0" />
                  <span className="min-w-0 truncate text-sm">{item.label}</span>
                  {/* Keeps "Add project" as tall as the project rows. */}
                  <span className="ml-auto size-7 shrink-0 sm:size-6" />
                </ComboboxItem>
              );
            }
            const project =
              item.kind === "project" ? (projectGroupByScopeKey.get(item.value) ?? null) : null;
            const isSelected =
              item.kind === "machine"
                ? item.environmentId === null
                  ? environmentScopeIds.length === 0
                  : environmentScopeIds.includes(item.environmentId)
                : project
                  ? projectScopeKeys.includes(item.value)
                  : projectScopeKeys.length === 0;
            const startsGroup =
              filteredProjectScopeItems.find((candidate) => candidate.kind === item.kind)?.value ===
              item.value;
            const itemNonSettledCount = getProjectScopeItemNonSettledCount(item, nonSettledCounts);
            return (
              <Fragment key={item.value}>
                {startsGroup ? (
                  <div
                    className="px-2 pt-2 pb-1 text-xs font-medium text-muted-foreground"
                    aria-hidden
                  >
                    {item.kind === "machine" ? gt`Machines` : gt`Projects`}
                  </div>
                ) : null}
                <ComboboxItem
                  hideIndicator
                  value={key}
                  index={index}
                  aria-posinset={index + 1}
                  aria-setsize={filteredKeys.length}
                  aria-selected={isSelected}
                  // The icon badge marks selection; Base UI's single value would shade one row.
                  data-selected={undefined}
                  onContextMenu={(event) => {
                    if (project) handleProjectSettings(event, project);
                  }}
                >
                  <ProjectScopeRowIcon isSelected={isSelected}>
                    {item.kind === "machine" ? (
                      <EnvironmentMachineIcon
                        kind={
                          item.environmentId === null
                            ? "desktop"
                            : (environmentMachineById.get(item.environmentId) ?? "server")
                        }
                        className="size-4 shrink-0"
                      />
                    ) : project ? (
                      <ProjectFavicon
                        project={project}
                        fallbackProjects={groupIconFallbacks(project.memberProjects, project)}
                        className="size-4 shrink-0"
                        defer
                      />
                    ) : (
                      <FolderIcon className="size-4 shrink-0" />
                    )}
                  </ProjectScopeRowIcon>
                  <span className="min-w-0 truncate text-sm">{item.label}</span>
                  {item.kind === "machine" && item.environmentId ? (
                    <MachineGroupConnectionStatus environmentId={item.environmentId} />
                  ) : null}
                  {item.kind === "machine" && item.environmentId ? (
                    <MachineGroupSlurmTime
                      environmentId={item.environmentId}
                      className="ml-0 text-muted-foreground"
                    />
                  ) : null}
                  <ProjectScopeNonSettledBadge count={itemNonSettledCount} />
                  {project && showProjectEnvironments ? (
                    <ProjectEnvironmentBadge
                      group={project}
                      primaryEnvironmentId={primaryEnvironmentId}
                      machineByEnvironmentId={environmentMachineById}
                    />
                  ) : null}
                  {project ? (
                    <ProjectRowActions
                      pin={
                        canPinProject(project) ? (
                          <ProjectPinButton
                            name={project.displayName}
                            pinned={project.pinned}
                            shortcutLabel={shortcutLabelForCommand(keybindings, "thread.pin")}
                            onToggle={() => toggleProjectGroupPin(project)}
                          />
                        ) : null
                      }
                      settings={
                        <Button
                          size="icon-xs"
                          variant="ghost-muted"
                          tabIndex={-1}
                          aria-hidden="true"
                          title={gt`Project settings for ${{ project: project.displayName }}`}
                          onPointerDown={(event) => event.stopPropagation()}
                          onClick={(event) => {
                            void handleProjectSettings(event, project);
                          }}
                        >
                          <SettingsIcon className="size-3.5" />
                        </Button>
                      }
                    />
                  ) : (
                    <span className="ml-auto size-7 shrink-0 sm:size-6" />
                  )}
                </ComboboxItem>
              </Fragment>
            );
          }}
        />
      </ComboboxPopup>
    </Combobox>
  );
}
