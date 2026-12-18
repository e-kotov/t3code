import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { ForkThreadQuota } from "./ForkThreadQuota";
import { ThreadDetailsUsage, type ThreadDetailsUsageInput } from "./ThreadDetailsUsage";

export function ForkThreadDetailsUsage(props: {
  usage: ThreadDetailsUsageInput;
  environmentId: EnvironmentId;
  threadId: ThreadId;
  gitCwd: string | null;
  isServerThread: boolean;
}) {
  return (
    <>
      <ThreadDetailsUsage
        {...props.usage}
        environmentId={props.environmentId}
        cwd={props.gitCwd}
      />
      <ForkThreadQuota
        environmentId={props.environmentId}
        threadId={props.threadId}
        isServerThread={props.isServerThread}
      />
    </>
  );
}
