import { useMessages } from "gt-react";
import {
  type EnvironmentConnectionPhase,
  machineGroupConnectionStatus,
} from "@t3tools/client-runtime/connection";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";

import { useEnvironmentPresentation } from "../state/presentation";
import { ConnectionStatusDot, connectionPhaseDotClassName } from "./ConnectionStatusDot";

function connectionPhasePingClassName(phase: EnvironmentConnectionPhase): string | null {
  return phase === "connecting" || phase === "reconnecting" ? "bg-warning/60 duration-2000" : null;
}

export function MachineGroupConnectionStatus(props: { environmentId: EnvironmentId }) {
  const messages = useMessages();
  const { presentation } = useEnvironmentPresentation(props.environmentId);
  if (!presentation) return null;
  const phase = presentation.connection.phase;
  const status = machineGroupConnectionStatus(presentation.entry.target.label, phase, messages);
  if (!status) return null;

  return (
    <ConnectionStatusDot
      tooltipText={status.label}
      dotClassName={connectionPhaseDotClassName(phase)}
      pingClassName={connectionPhasePingClassName(phase)}
    />
  );
}
