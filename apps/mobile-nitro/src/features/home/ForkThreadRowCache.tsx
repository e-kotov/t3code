import { ForkThreadCachePolicy, type CacheThread } from "../thread/ForkThreadCachePolicy.tsx";
import { renderThreadRowCacheNode } from "./ForkThreadRowCacheItem.tsx";

/** Card row cache line: the same current compact usage HUD and the thread's idle-policy chip. */
export function ForkThreadRowCache(props: {
  readonly thread: CacheThread;
  readonly fade?: boolean | undefined;
  readonly followEnvironment?: boolean | undefined;
}) {
  return (
    <>
      {renderThreadRowCacheNode(props.thread.cacheHud, props.fade, props.followEnvironment)}
      <ForkThreadCachePolicy thread={props.thread} />
    </>
  );
}
