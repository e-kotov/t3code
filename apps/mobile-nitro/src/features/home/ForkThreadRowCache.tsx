import { Text, View } from "nitro-ui-renderer";

import { useTheme } from "../../ui/theme.ts";
import { cacheHudColor, useCacheHudView } from "../thread/ForkCacheHud.tsx";
import {
  type CacheThread,
  ThreadCachePolicyChip,
  useThreadCachePolicy,
} from "../thread/ForkThreadCachePolicy.tsx";

/**
 * apps/mobile's row cache line: the compact HUD (`~09:36 100% ⇣123k`) and the thread's idle
 * cache policy.
 */
export function ForkThreadRowCache(props: {
  readonly thread: CacheThread;
  readonly color: string;
}) {
  const theme = useTheme();
  const view = useCacheHudView(props.thread.cacheHud);
  const menu = useThreadCachePolicy(props.thread);
  // Rows keep their height unless there is cache data or a policy other than the default.
  if (view === null && (menu === null || menu.policy === "default")) return null;
  return (
    <View layout={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Text
        fontSize={12}
        color={view === null ? props.color : cacheHudColor(theme, view.state)}
        numberOfLines={1}
        layout={{ flex: 1 }}
      >
        {view?.cacheText ?? ""}
      </Text>
      {menu === null ? null : <ThreadCachePolicyChip thread={props.thread} menu={menu} />}
    </View>
  );
}
