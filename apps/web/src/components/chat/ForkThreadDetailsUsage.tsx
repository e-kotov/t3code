import type { ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ComponentProps } from "react";
import { ForkThreadQuota } from "./ForkThreadQuota";
import { ThreadDetailsUsage as UpstreamThreadDetailsUsage } from "./ThreadDetailsUsage";

export { ThreadDetailsContext, type ThreadDetailsUsageInput } from "./ThreadDetailsUsage";

export function ThreadDetailsUsage({
  threadId,
  isServerThread,
  ...usage
}: ComponentProps<typeof UpstreamThreadDetailsUsage> & {
  threadId: ThreadId;
  isServerThread: boolean;
}) {
  return (
    <>
      <UpstreamThreadDetailsUsage {...usage} />
      <ForkThreadQuota
        environmentId={usage.environmentId}
        threadId={threadId}
        isServerThread={isServerThread}
      />
    </>
  );
}
