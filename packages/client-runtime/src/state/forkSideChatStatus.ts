import { threadFollowsConnection, type EnvironmentThreadShell } from "./models.ts";

/** Match the side-chat tab's running dot, including work delegated to a linked environment. */
export function forkSideChatIsRunning(
  shell:
    | Pick<EnvironmentThreadShell, "runtime" | "pendingBackgroundTasks" | "remoteWorking">
    | null
    | undefined,
): boolean {
  return shell != null && (threadFollowsConnection(shell) || shell.remoteWorking === true);
}
