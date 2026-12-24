import { decodeTermuxState, type DeviceCommand } from "@t3tools/contracts/fork/deviceCommands";

import { t3Platform } from "../../platform/native.ts";
import { deviceNative } from "./deviceNative.ts";

function requireTermux() {
  const native = deviceNative();
  if (!native)
    throw new Error(
      "This build does not include Termux commands. Install an updated Android build.",
    );
  return native;
}

export function readTermuxCommands() {
  return decodeTermuxState(JSON.parse(requireTermux().termuxState()));
}
export function saveTermuxCommands(commands: ReadonlyArray<DeviceCommand>) {
  requireTermux().saveTermuxCommands(JSON.stringify({ commands }));
}
export function runTermuxCommand(commandId: string) {
  requireTermux().runTermuxCommand(commandId);
}
export function testTermuxConnection() {
  requireTermux().testTermuxConnection();
}
export function clearTermuxWaitingStatus(runId: string) {
  requireTermux().clearTermuxWaiting(runId);
}

export async function requestTermuxPermission() {
  const result = await requireTermux().requestTermuxPermission();
  if (result === "never_ask_again") t3Platform().openAppSettings();
}
