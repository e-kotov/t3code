import {
  AuthAccessReadScope,
  type AuthSessionState,
  sessionGrantsScope,
} from "@t3tools/contracts/auth";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { PeerLinkSummary } from "@t3tools/contracts/peerLink";
import * as DateTime from "effect/DateTime";
import type { EnvironmentPresentation } from "./connection/presentation.ts";
import { linkableMachines, offersLinkedEnvironments, type LinkableMachine } from "./linkRequest.ts";
import {
  manualLinkOrigin,
  type ManualLinkSourceState,
  type ManualLinkTarget,
} from "./forkMobileLinkForm.ts";

export function manualLinkSourceState(input: {
  readonly presentation: EnvironmentPresentation | null;
  readonly session: AuthSessionState | null;
  readonly transport: object | null;
  readonly generation: number;
}): ManualLinkSourceState {
  return {
    enabled: input.presentation?.entry.enabled === true,
    connected: input.presentation?.connection.phase === "connected",
    supported: offersLinkedEnvironments(input.presentation?.serverConfig),
    allowed: input.session !== null && sessionGrantsScope(input.session, AuthAccessReadScope),
    sessionId: input.session?.sessionId ?? null,
    transport: input.transport,
    generation: input.generation,
  };
}

export function manualLinkMachines(
  source: EnvironmentId,
  presentations: ReadonlyMap<EnvironmentId, EnvironmentPresentation>,
  links: ReadonlyArray<PeerLinkSummary>,
) {
  return linkableMachines({
    environments: [...presentations].map(([environmentId, presentation]) => ({
      ...presentation,
      environmentId,
    })),
    threadEnvironmentId: source,
    links,
    connect: new Map(),
  }).filter((machine) => !links.some((link) => link.environmentId === machine.environmentId));
}

export function linkRelationshipKey(link: PeerLinkSummary): string {
  return JSON.stringify([
    link.environmentId,
    link.label,
    link.urls,
    link.access,
    DateTime.toEpochMillis(link.linkedAt),
    DateTime.toEpochMillis(link.expiresAt),
  ]);
}

export function renewManualLinkTarget(
  source: EnvironmentId,
  link: PeerLinkSummary,
): ManualLinkTarget {
  return {
    sourceEnvironmentId: source,
    expectedEnvironmentId: link.environmentId,
    expectedLabel: link.label,
    urls: link.urls,
    access: link.access,
    renewsAt: linkRelationshipKey(link),
  };
}

export function newManualLinkTarget(source: EnvironmentId): ManualLinkTarget {
  return {
    sourceEnvironmentId: source,
    expectedEnvironmentId: null,
    expectedLabel: null,
    urls: [""],
    access: "approval-required",
    renewsAt: null,
  };
}

function validRenewal(target: ManualLinkTarget, links: ReadonlyArray<PeerLinkSummary>): boolean {
  return target.renewsAt === null
    ? target.expectedEnvironmentId !== null &&
        !links.some((link) => link.environmentId === target.expectedEnvironmentId)
    : links.some((link) => linkRelationshipKey(link) === target.renewsAt);
}

function manualLinkAddresses(urls: ReadonlyArray<string>): ReadonlyArray<string> {
  const valid = urls.filter((url) => manualLinkOrigin(url) !== null);
  return valid.length > 0 ? valid : [""];
}

export function manualMachineKey(machine: LinkableMachine): string {
  return JSON.stringify([
    machine.environmentId,
    machine.label,
    machine.urls,
    machine.saved?.enabled,
    machine.connected,
    machine.saved?.connection.phase,
  ]);
}

export function chooseManualMachine(
  source: EnvironmentId,
  machine: LinkableMachine,
): ManualLinkTarget {
  return {
    ...newManualLinkTarget(source),
    expectedEnvironmentId: machine.environmentId,
    expectedLabel: machine.label,
    urls: manualLinkAddresses(machine.urls),
    knownKey: manualMachineKey(machine),
  };
}

function validManualMachine(
  target: ManualLinkTarget,
  machines: ReadonlyArray<LinkableMachine>,
): boolean {
  return (
    target.knownKey === undefined ||
    machines.some((machine) => manualMachineKey(machine) === target.knownKey)
  );
}

export function manualLinkHealth(
  link: PeerLinkSummary,
  nowMs: number,
): "expired" | "unreachable" | "reachable" {
  if (link.status === "expired" || DateTime.toEpochMillis(link.expiresAt) <= nowMs)
    return "expired";
  if (link.status === "unreachable" || link.lastError !== null) return "unreachable";
  return "reachable";
}

export function validManualLinkTarget(
  target: ManualLinkTarget,
  presentations: ReadonlyMap<EnvironmentId, EnvironmentPresentation>,
  links: ReadonlyArray<PeerLinkSummary>,
): boolean {
  return (
    validRenewal(target, links) &&
    validManualMachine(target, manualLinkMachines(target.sourceEnvironmentId, presentations, links))
  );
}
