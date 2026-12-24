import { orderPinnedEnvironmentsFirst } from "@t3tools/client-runtime/state/presentation";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { EnvironmentMachineKind } from "@t3tools/contracts/environment";
import {
  buildConversationListFilterSubmenus,
  workingOnlyFilterTitle,
} from "./conversationListOptions";
import { projectFilterOptionPresentation } from "./mobileNonSettledCounts";
import * as Arr from "effect/Array";
import * as Order from "effect/Order";

import {
  machineFilterOptionPresentation,
  type MachineFilterDetails,
} from "./machineFilterPresentation";
import { mSource, msg } from "gt-react-native";

import { ENVIRONMENT_MACHINE_SYMBOLS } from "../../components/environmentMachineSymbols";
import type { AppBarMenuItem } from "../../components/ui/AppBar.types";
import type { MessageResolver } from "../../i18n/messages";
import type { WorkspaceEnvironment } from "../../state/workspaceModel";

export interface HomeListFilterMenuEnvironment extends MachineFilterDetails {
  readonly environmentId: EnvironmentId;
  readonly label: string;
}

export function homeListFilterEnvironments(
  environments: ReadonlyArray<WorkspaceEnvironment>,
  machineByEnvironmentId: ReadonlyMap<EnvironmentId, EnvironmentMachineKind>,
) {
  return orderPinnedEnvironmentsFirst(
    Arr.sort(
      environments
        .filter((environment) => environment.isEnabled)
        .map((environment) => ({
          environmentId: environment.environmentId,
          label: environment.environmentLabel,
          icon: ENVIRONMENT_MACHINE_SYMBOLS[
            machineByEnvironmentId.get(environment.environmentId) ?? "server"
          ],
          connectionState: environment.connectionState,
          isPinned: environment.isPinned,
        })),
      Order.mapInput(Order.String, (environment: { readonly label: string }) => environment.label),
    ),
    (environment) => environment.isPinned,
  );
}

export interface HomeListFilterMenuProject {
  readonly key: string;
  readonly label: string;
  readonly nonSettledCount?: number;
}

export function buildHomeListFilterMenuItems(
  props: {
    readonly environments: ReadonlyArray<HomeListFilterMenuEnvironment>;
    readonly projects: ReadonlyArray<HomeListFilterMenuProject>;
    readonly selectedEnvironmentId: EnvironmentId | null;
    readonly selectedProjectKey: string | null;
    readonly onEnvironmentChange: (environmentId: EnvironmentId | null) => void;
    readonly onProjectChange: (projectKey: string | null) => void;
    readonly workingCount?: number;
    readonly onSelectThreads?: () => void;
  } & Parameters<typeof buildConversationListFilterSubmenus>[0],
  resolve: MessageResolver = mSource,
): AppBarMenuItem[] {
  const items: AppBarMenuItem[] = [
    ...(props.onSelectThreads
      ? [
          {
            id: "select-threads",
            title: resolve(msg("Select threads")),
            icon: "checkmark.circle",
            onPress: props.onSelectThreads,
          },
        ]
      : []),
    {
      id: "environment",
      title: resolve(msg({ context: "filter menu heading" })`Environment`),
      items: [
        {
          id: "all-environments",
          title: resolve(msg("All environments")),
          selected: props.selectedEnvironmentId === null,
          onPress: () => props.onEnvironmentChange(null),
        },
        ...props.environments.map((environment) => ({
          id: `environment:${environment.environmentId}`,
          ...machineFilterOptionPresentation(environment),
          selected: props.selectedEnvironmentId === environment.environmentId,
          onPress: () => props.onEnvironmentChange(environment.environmentId),
        })),
      ],
    },
  ];

  if (props.projects.length > 0) {
    items.push({
      id: "project",
      title: resolve(msg({ context: "filter menu heading" })`Project`),
      items: [
        {
          id: "project:all",
          title: resolve(msg("All projects")),
          selected: props.selectedProjectKey === null,
          onPress: () => props.onProjectChange(null),
        },
        ...props.projects.map((project) => ({
          id: `project:${project.key}`,
          ...projectFilterOptionPresentation(project),
          selected: props.selectedProjectKey === project.key,
          onPress: () => props.onProjectChange(project.key),
        })),
      ],
    });
  }
  if (props.onWorkingOnlyChange) {
    items.push({
      id: "working:only",
      title: workingOnlyFilterTitle(props.workingCount ?? 0, resolve),
      selected: props.workingOnly ?? false,
      onPress: () => props.onWorkingOnlyChange?.(!props.workingOnly),
    });
  }
  items.push(...buildConversationListFilterSubmenus(props, resolve));

  return items;
}
