import { useEffect } from "react";

import { useComposerDraftStore } from "../../composerDraftStore";
import { useStableCallback } from "../../hooks/useStableCallback";
import { registerCommands } from "../../shortcuts/dispatcher";
import { readThreadShell } from "../../state/entities";
import type { ThreadRouteTarget } from "../../threadRoutes";
import {
  type ProjectGroupLike,
  sidebarProjectScopeKeyFor,
  toggleSidebarProjectScope,
} from "./sidebarProjectFilterShortcut.logic";

// Resolved like the chat route commands: the thread shell, else its unsent draft.
function readRouteProjectRef(target: ThreadRouteTarget | null) {
  if (target === null) return null;
  const drafts = useComposerDraftStore.getState();
  if (target.kind === "draft") return drafts.getDraftSession(target.draftId);
  return readThreadShell(target.threadRef) ?? drafts.getDraftThread(target.threadRef);
}

/** `sidebar.filterByProject` toggles the sidebar filter to the open thread's project. */
export function useSidebarFilterByProjectShortcut(input: {
  readonly routeTarget: ThreadRouteTarget | null;
  readonly projectGroups: readonly ProjectGroupLike[];
  readonly projectScopeKeys: readonly string[];
  readonly setProjectScopeKeys: (keys: readonly string[]) => void;
}) {
  const handle = useStableCallback((event: KeyboardEvent) => {
    const projectKey = sidebarProjectScopeKeyFor(
      readRouteProjectRef(input.routeTarget),
      input.projectGroups,
    );
    if (projectKey === null) return false;
    event.preventDefault();
    // A held key would flip the filter on every repeat.
    if (event.repeat) return;
    input.setProjectScopeKeys(toggleSidebarProjectScope(input.projectScopeKeys, projectKey));
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- registers the sidebar filter shortcut while the sidebar is mounted
  useEffect(() => registerCommands({ "sidebar.filterByProject": handle }), [handle]);
}
