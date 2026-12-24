import { AuthTerminalOperateScope } from "@t3tools/contracts/auth";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";

import { readEnvironment } from "~/state/environments";
import { canForwardPorts, readForwardLocality } from "~/state/portForwards";
import { readEnvironmentScope } from "~/state/session";

import { tunnelsEnvironmentLoopback } from "./browserTargetResolver";

/** A clicked span can belong to a machine other than the thread hosting the browser. */
export function readBrowserForwardOverride(environmentId: EnvironmentId) {
  const environment = readEnvironment(environmentId);
  const forwardable =
    readEnvironmentScope(environmentId, AuthTerminalOperateScope) &&
    environment?.connection.phase === "connected" &&
    canForwardPorts(environment);
  return {
    forwardable,
    locality: forwardable ? readForwardLocality(environmentId) : "unknown",
    tunnelsLoopback: tunnelsEnvironmentLoopback(environment?.entry.target),
  };
}
