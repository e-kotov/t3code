import { THREAD_TREE_LINKS_WS_METHOD } from "@t3tools/contracts";
import { createEnvironmentRpcQueryAtomFamily } from "@t3tools/client-runtime/state/runtime";

import { connectionAtomRuntime } from "../connection/runtime";

/** Read while the thread tree is open; a launch or delegation adds children between opens. */
export const threadTreeLinks = createEnvironmentRpcQueryAtomFamily(connectionAtomRuntime, {
  label: "environment-data:orchestration:thread-tree-links",
  tag: THREAD_TREE_LINKS_WS_METHOD,
  staleTimeMs: 15_000,
  idleTtlMs: 30_000,
});
