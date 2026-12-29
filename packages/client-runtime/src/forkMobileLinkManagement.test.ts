import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { PeerLinkSummary } from "@t3tools/contracts/peerLink";
import type { AuthSessionState } from "@t3tools/contracts/auth";
import * as DateTime from "effect/DateTime";
import * as Option from "effect/Option";
import { describe, expect, it } from "vite-plus/test";
import { BearerConnectionProfile } from "./connection/catalog.ts";
import { BearerConnectionTarget } from "./connection/model.ts";
import type { EnvironmentPresentation } from "./connection/presentation.ts";
import { manualLinkInput, usableManualLinkSource } from "./forkMobileLinkForm.ts";
import {
  chooseManualMachine,
  manualLinkMachines,
  manualLinkSourceState,
  renewManualLinkTarget,
  validManualLinkTarget,
} from "./forkMobileLinkManagement.ts";
const source = EnvironmentId.make("one");
const peer = EnvironmentId.make("two");
const third = EnvironmentId.make("three");
function presentation(environmentId: EnvironmentId, url: string): EnvironmentPresentation {
  const label = "same label";
  const connectionId = `${environmentId}-local`;
  return {
    entry: {
      target: new BearerConnectionTarget({ environmentId, label, connectionId }),
      profile: Option.some(
        new BearerConnectionProfile({
          environmentId,
          label,
          connectionId,
          httpBaseUrl: url,
          wsBaseUrl: url,
        }),
      ),
      enabled: true,
    },
    connection: { phase: "connected", error: null, traceId: null },
    serverConfig: null,
    refusedRouteIds: [],
  };
}
function link(): PeerLinkSummary {
  return {
    environmentId: peer,
    label: "peer",
    urls: ["https://p.test"],
    access: "read-only",
    linkedAt: DateTime.makeUnsafe("2026-12-29"),
    expiresAt: DateTime.makeUnsafe("2027-01-02"),
    lastReachedAt: null,
    lastError: null,
    status: "reachable",
  };
}
describe("scoped mobile settings links", () => {
  it("binds same-label targets by ID and rejects changed routes", () => {
    const presentations = new Map([
      [source, presentation(source, "https://s.test")],
      [peer, presentation(peer, "https://p.test")],
      [third, presentation(third, "https://t.test")],
    ]);
    const machines = manualLinkMachines(source, presentations, []);
    expect(machines.map((x) => x.environmentId)).toEqual([peer, third]);
    const picked = chooseManualMachine(source, machines[1]!);
    expect(manualLinkInput(picked, "fake")?.expectedEnvironmentId).toBe(third);
    expect(validManualLinkTarget(picked, presentations, [])).toBe(true);
    expect(
      manualLinkMachines(source, presentations, [{ ...link(), status: "expired" }]).map(
        (row) => row.environmentId,
      ),
    ).toEqual([third]);
    expect(
      validManualLinkTarget(chooseManualMachine(source, machines[0]!), presentations, [link()]),
    ).toBe(false);
    presentations.set(third, presentation(third, "https://changed.test"));
    expect(validManualLinkTarget(picked, presentations, [])).toBe(false);
  });
  it("renews only the exact existing relationship, preserving access and expected identity", () => {
    const row = link();
    const target = renewManualLinkTarget(source, row);
    expect(manualLinkInput({ ...target, urls: ["https://alternate.test"] }, "fake")).toMatchObject({
      expectedEnvironmentId: peer,
      access: "read-only",
    });
    expect(validManualLinkTarget(target, new Map(), [row])).toBe(true);
    expect(validManualLinkTarget(target, new Map(), [])).toBe(false);
    expect(
      validManualLinkTarget(target, new Map(), [
        { ...row, linkedAt: DateTime.makeUnsafe("2026-12-30") },
      ]),
    ).toBe(false);
    expect(validManualLinkTarget(target, new Map(), [{ ...row, access: "full-access" }])).toBe(
      false,
    );
  });
  it("does not offer list or link when managed policy or exact read permission denies", () => {
    const base = presentation(source, "https://s.test");
    const config = {
      environment: { capabilities: { peerLinks: true } },
    } as EnvironmentPresentation["serverConfig"];
    const allowed: AuthSessionState = {
      authenticated: true,
      permissions: ["access:read"],
      auth: {
        policy: "remote-reachable",
        bootstrapMethods: [],
        sessionMethods: [],
        sessionCookieName: "test",
      },
    };
    const live = {
      presentation: { ...base, serverConfig: config },
      session: allowed,
      transport: {},
      generation: 1,
    };
    expect(usableManualLinkSource(manualLinkSourceState(live))).toBe(true);
    expect(usableManualLinkSource(manualLinkSourceState({ ...live, presentation: base }))).toBe(
      false,
    );
    expect(
      usableManualLinkSource(
        manualLinkSourceState({ ...live, session: { ...allowed, permissions: [] } }),
      ),
    ).toBe(false);
    expect(
      usableManualLinkSource(
        manualLinkSourceState({
          ...live,
          presentation: {
            ...base,
            serverConfig: {
              ...config!,
              managedPolicy: { limits: { linkedEnvironments: false } },
            } as EnvironmentPresentation["serverConfig"],
          },
        }),
      ),
    ).toBe(false);
  });
});
