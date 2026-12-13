import { samplePreviewCacheHud } from "@t3tools/client-runtime/thread-row-preview-threads";
import type { ReactNode } from "react";
import { View } from "react-native";

import { CacheHud } from "./CacheHud";
import {
  resolveThreadRowCachePlan,
  type ResolveThreadRowCacheOptions,
  type RowCacheThread,
} from "./forkThreadRowCacheLogic";
import { ThreadCachePolicyControl } from "./ThreadCachePolicyControl";

export function threadRowCacheNode(
  thread: RowCacheThread,
  options?: ResolveThreadRowCacheOptions,
): ReactNode {
  const plan = resolveThreadRowCachePlan(thread, options);
  if (!plan) return null;
  if (!plan.hud) {
    return <ThreadCachePolicyControl thread={thread} compact />;
  }
  return (
    <View className="min-w-0 shrink flex-row items-center gap-1.5">
      <View className="min-w-0 shrink">
        <CacheHud hud={plan.hud} compact />
      </View>
      {plan.showPolicyControl ? <ThreadCachePolicyControl thread={thread} compact /> : null}
    </View>
  );
}

export function sampleThreadRowCacheNode(now: number): ReactNode {
  return <CacheHud hud={samplePreviewCacheHud(now)} compact />;
}
