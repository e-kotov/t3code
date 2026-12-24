import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import * as AsyncResult from "effect/reactivity/AsyncResult";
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
