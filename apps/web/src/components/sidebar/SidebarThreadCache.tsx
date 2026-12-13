import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { ReactNode } from "react";

import { ThreadCachePolicyControl } from "../ThreadCachePolicyControl";
import { CacheHud } from "../chat/CacheHud";

type CacheThread = Pick<
  EnvironmentThreadShell,
  "environmentId" | "id" | "cacheHud" | "modelSelection"
>;

/**
 * Returns the row's prompt-cache item, or null when the thread has no cache telemetry so empty
 * layout lines still collapse under "Fit each thread".
 */
export function sidebarThreadRowCacheNode(
  thread: CacheThread,
  preview?: boolean,
): ReactNode {
  if (!thread.cacheHud) return null;
  return <SidebarThreadRowCache thread={thread} preview={preview} />;
}

export function SidebarThreadRowCache(props: {
  readonly thread: CacheThread;
  readonly preview?: boolean | undefined;
}) {
  if (!props.thread.cacheHud) return null;
  return (
    <span className="flex h-4 min-w-0 shrink-[0.01] items-center gap-1.5">
      <span className="flex min-w-0">
        <CacheHud hud={props.thread.cacheHud} compact />
      </span>
      {props.preview ? null : (
        <ThreadCachePolicyControl
          environmentId={props.thread.environmentId}
          threadId={props.thread.id}
          instanceId={props.thread.modelSelection.instanceId}
          model={props.thread.modelSelection.model}
          driver={props.thread.cacheHud.driver}
          reveal
        />
      )}
    </span>
  );
}
