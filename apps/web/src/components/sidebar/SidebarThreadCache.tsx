import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { ReactNode } from "react";

import { ThreadCachePolicyControl } from "../ThreadCachePolicyControl";
import { CacheHud } from "../chat/CacheHud";

type CacheThread = Pick<
  EnvironmentThreadShell,
  "environmentId" | "id" | "cacheHud" | "modelSelection"
>;

/**
 * Returns the row's prompt-cache item, keeping the live policy control mounted before telemetry
 * arrives while returning null for telemetry-less preview rows.
 */
export function sidebarThreadRowCacheNode(thread: CacheThread, preview?: boolean): ReactNode {
  if (preview && !thread.cacheHud) return null;
  return <SidebarThreadRowCache thread={thread} preview={preview} />;
}

function SidebarThreadRowCache(props: {
  readonly thread: CacheThread;
  readonly preview?: boolean | undefined;
}) {
  const hud = props.thread.cacheHud;
  const policyControl = props.preview ? null : (
    <ThreadCachePolicyControl
      environmentId={props.thread.environmentId}
      threadId={props.thread.id}
      instanceId={props.thread.modelSelection.instanceId}
      model={props.thread.modelSelection.model}
      driver={hud?.driver}
      reveal
    />
  );
  if (!hud) return policyControl;
  return (
    <span className="flex h-4 min-w-0 shrink-[0.01] items-center gap-1.5">
      <span className="flex min-w-0">
        <CacheHud hud={hud} compact />
      </span>
      {policyControl}
    </span>
  );
}
