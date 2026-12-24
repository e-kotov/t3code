import { cacheHudQuotaForModel, focusedCacheHud } from "@t3tools/shared/cacheHud";
import {
  deriveReportedModelSelection,
  formatModelSelectionEffort,
} from "@t3tools/client-runtime/state/thread-execution";
import { useAtomValue } from "@effect/atom-react";
import * as Atom from "effect/reactivity/Atom";
import type { EnvironmentThreadStructure } from "@t3tools/client-runtime/state/models";
import { environmentThreadDetails } from "../../state/threads";
import { useThreadSelection } from "../../state/use-thread-selection";
import type { ServerConfig } from "@t3tools/contracts/server";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { ComponentProps } from "react";
import { CacheHud } from "./CacheHud";
import { ThreadHeader } from "./ThreadHeader";
import { MobileContextControl } from "./MobileContextControl";
import { useThreadHeaderActionsMenu } from "./useThreadHeaderActionsMenu";

const emptyDetail = Atom.make<EnvironmentThreadStructure | null>(null);

export function CacheThreadHeader({
  cacheThread,
  cacheServerConfig,
  ...props
}: Omit<ComponentProps<typeof ThreadHeader>, "children" | "recentSnoozes"> & {
  readonly cacheThread: EnvironmentThreadShell;
  readonly cacheServerConfig: ServerConfig | null;
}) {
  const { selectedThreadDetailRef } = useThreadSelection();
  const detail = useAtomValue(
    selectedThreadDetailRef === null
      ? emptyDetail
      : environmentThreadDetails.quietThreadAtom(selectedThreadDetailRef),
  );
  const hud = focusedCacheHud(cacheThread.cacheHud, detail?.projection);
  const threadActions = useThreadHeaderActionsMenu(cacheThread);
  const snooze = threadActions.menu?.items.find(({ id }) => id === "snooze");
  const recentSnoozes =
    snooze && "items" in snooze
      ? snooze.items.filter(({ id }) => id.startsWith("snooze:recent:"))
      : undefined;
  const headerMenu = threadActions.menu && {
    ...threadActions.menu,
    items: props.thread
      ? threadActions.menu.items.filter(({ id }) => id === "rename" || id === "regenerate-title")
      : threadActions.menu.items,
  };
  const modelSelection = cacheThread.modelSelection;
  const provider = cacheServerConfig?.providers.find(
    (entry) => entry.instanceId === modelSelection.instanceId,
  );
  return (
    <ThreadHeader {...props} headerMenu={headerMenu} {...(recentSnoozes ? { recentSnoozes } : {})}>
      {threadActions.sheet}
      <CacheHud
        hud={hud}
        contextControl={<MobileContextControl hud={hud} thread={cacheThread} />}
        modelLabel={modelSelection.model}
        effortLabel={formatModelSelectionEffort(
          modelSelection,
          provider?.models,
          detail ? deriveReportedModelSelection(detail.projection) : null,
        )}
        quota={cacheHudQuotaForModel(provider, modelSelection.model)}
      />
    </ThreadHeader>
  );
}
