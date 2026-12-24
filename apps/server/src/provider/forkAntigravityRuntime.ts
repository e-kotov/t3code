import type { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { ProviderSetupError } from "@t3tools/contracts/providerSetup";
import * as Effect from "effect/Effect";

/** The release pin does not replace an existing managed installation. */
export function checkAntigravityRuntime(version: string | null, instanceId: ProviderInstanceId) {
  return version !== null && /^v?1\.4\.[234](?:$|[-+])/.test(version)
    ? Effect.fail(
        new ProviderSetupError({
          instanceId,
          operation: "resolve",
          detail:
            `Antigravity ACP ${version} writes a run-workflow SKILL.md into session workspaces. ` +
            "In Settings > Providers on this environment, choose Update Antigravity to install the supported Antigravity CLI. " +
            "If Binary path is set, replace that runtime with agy 1.5.12 or newer, or clear the override first.",
        }),
      )
    : Effect.void;
}
