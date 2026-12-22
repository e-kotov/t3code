import type { EnvironmentId } from "@t3tools/contracts";
import { AsyncResult } from "effect/reactivity";
import { appAtomRegistry } from "./atom-registry";
import { mobilePreferencesAtom } from "./preferences";

/** A machine-specific list must not redirect a new thread to another machine. */
export function isScopedNewThreadProject(environmentId: EnvironmentId): boolean {
  const preferences = appAtomRegistry.get(mobilePreferencesAtom);
  return (
    AsyncResult.isSuccess(preferences) &&
    preferences.value.threadListFilters?.environmentId === environmentId
  );
}
