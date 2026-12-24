import type * as Path from "effect/Path";
import * as ChildProcess from "effect/process/ChildProcess";

export const FORK_HISTORY_SWIPE_RESOURCE = {
  from: "apps/desktop/prod-resources/fork-history-swipe",
  to: "fork-history-swipe",
} as const;

export function forkSwipeBuildCommand(
  path: Path.Path,
  repoRoot: string,
  resources: string,
  arch: string,
) {
  return ChildProcess.make(
    "node",
    [
      path.join(repoRoot, "apps/desktop/scripts/build-fork-history-swipe.mjs"),
      "--arch",
      arch,
      "--output",
      path.join(resources, FORK_HISTORY_SWIPE_RESOURCE.to, "libt3-history-swipe.dylib"),
    ],
    { cwd: repoRoot },
  );
}
