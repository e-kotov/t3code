import { MACHINE_SYMBOLS } from "@t3tools/client-runtime/machine-symbols";
import type { EnvironmentMachineKind } from "@t3tools/contracts/environment";
import type { AppSymbolName } from "./ui/AppSymbol";

// Apart from EnvironmentMachineSymbol, so menu logic can use the names without React Native.
export const ENVIRONMENT_MACHINE_SYMBOLS: typeof MACHINE_SYMBOLS &
  Record<EnvironmentMachineKind, AppSymbolName> = MACHINE_SYMBOLS;
