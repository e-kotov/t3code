import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { useAtomValue } from "@effect/atom-react";
import * as Atom from "effect/reactivity/Atom";
import { serverEnvironment } from "../../state/server";
import { legacyProviderFieldAllowed } from "./forkMachineIdleProviderFieldPolicy";

const machineIdlePolicyEnabledAtom = Atom.family((environmentId: EnvironmentId | undefined) =>
  Atom.make(
    (get) =>
      environmentId !== undefined &&
      get(serverEnvironment.settingsValueAtom(environmentId))?.machineIdlePolicy !== undefined,
  ),
);

/** The machine-level policy replaces only Claude's legacy per-account field. */
export function useLegacyProviderFieldAllowed(
  environmentId: EnvironmentId | undefined,
  driverKind: string | undefined,
) {
  const hideIdleCompaction = useAtomValue(machineIdlePolicyEnabledAtom(environmentId));
  return (key: string) => legacyProviderFieldAllowed(hideIdleCompaction, driverKind, key);
}
