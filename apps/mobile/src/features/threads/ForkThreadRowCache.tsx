import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { samplePreviewCacheHud } from "@t3tools/client-runtime/thread-row-preview-threads";
import type { ReactNode } from "react";
import { View } from "react-native";

import { CacheHud } from "./CacheHud";
import { ThreadCachePolicyControl } from "./ThreadCachePolicyControl";

type CacheThread = Pick<
  EnvironmentThreadShell,
  "environmentId" | "id" | "cacheHud" | "modelSelection"
>;

export function threadRowCacheNode(thread: CacheThread, preview?: boolean): ReactNode {
  if (!thread.cacheHud) return null;
  return (
    <View className="min-w-0 shrink flex-row items-center gap-1.5">
      <View className="min-w-0 shrink">
        <CacheHud hud={thread.cacheHud} compact />
      </View>
      {preview ? null : <ThreadCachePolicyControl thread={thread} compact />}
    </View>
  );
}

export function sampleThreadRowCacheNode(now: number): ReactNode {
  return <CacheHud hud={samplePreviewCacheHud(now)} compact />;
}
