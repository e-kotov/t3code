import {
  EnvironmentId,
  ProviderDriverKind,
  ProviderInstanceId,
  type ServerProvider,
} from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { collectLimitAccounts, type LimitPresentations } from "./usageLimits.ts";

const FP_A1 = "antigravity-google-email:a1";
const FP_A2 = "antigravity-google-email:a2";

function provider(input: {
  readonly instanceId: string;
  readonly email?: string;
  readonly fingerprint?: string;
  readonly driver?: string;
}): ServerProvider {
  return {
    instanceId: ProviderInstanceId.make(input.instanceId),
    driver: ProviderDriverKind.make(input.driver ?? "antigravity"),
    enabled: true,
    installed: true,
    version: "1.5.23",
    status: "ready",
    auth: {
      status: "authenticated",
      type: "oauth-personal",
      label: "Google account",
      ...(input.email ? { email: input.email } : {}),
    },
    checkedAt: "2026-12-12T19:22:54Z",
    models: [],
    slashCommands: [],
    skills: [],
    usageLimits: {
      checkedAt: "2026-12-12T19:22:52Z",
      ...(input.fingerprint ? { credentialFingerprint: input.fingerprint } : {}),
      windows: [{ id: "gemini-weekly", kind: "weekly", label: "Weekly", usedPercent: 4 }],
    },
  };
}

type Machine = readonly [
  EnvironmentId,
  {
    readonly entry: { readonly target: { readonly label: string } };
    readonly serverConfig: { readonly providers: readonly ServerProvider[] };
  },
];

const machine = (label: string, providers: readonly ServerProvider[]): Machine => [
  EnvironmentId.make(`env-${label}`),
  { entry: { target: { label } }, serverConfig: { providers } },
];

function permutations<T>(items: readonly T[]): T[][] {
  if (items.length <= 1) return [[...items]];
  return items.flatMap((item, index) =>
    permutations(items.filter((_, other) => other !== index)).map((rest) => [item, ...rest]),
  );
}

// Each displayed account, named by the machines that reported it.
const accountsOf = (machines: readonly Machine[]) =>
  collectLimitAccounts(new Map(machines) satisfies LimitPresentations)
    .map((account) =>
      account.environments
        .map((entry) => entry.label)
        .toSorted()
        .join("+"),
    )
    .toSorted();

describe("forkFingerprintEmailResolver", () => {
  it("joins a machine that reports only the email fingerprint to that account", () => {
    const machines = [
      machine("Mac", [
        provider({ instanceId: "antigravity", email: "A1@example.com", fingerprint: FP_A1 }),
        provider({ instanceId: "antigravity_two", email: "a2@example.com", fingerprint: FP_A2 }),
      ]),
      machine("Workstation", [
        provider({ instanceId: "antigravity", email: "a1@example.com", fingerprint: FP_A1 }),
        provider({ instanceId: "antigravity_two", email: "a2@example.com", fingerprint: FP_A2 }),
      ]),
      machine("Cluster", [provider({ instanceId: "antigravity", fingerprint: FP_A1 })]),
    ];
    for (const order of permutations(machines)) {
      expect(accountsOf(order)).toEqual(["Cluster+Mac+Workstation", "Mac+Workstation"]);
      const emails = collectLimitAccounts(new Map(order) satisfies LimitPresentations).map(
        (account) => account.email?.toLowerCase(),
      );
      expect(emails.toSorted()).toEqual(["a1@example.com", "a2@example.com"]);
    }
  });

  it("lends no address when a fingerprint or an address is paired ambiguously", () => {
    const sharedFingerprint = [
      machine("Mac", [
        provider({ instanceId: "antigravity", email: "a1@example.com", fingerprint: FP_A1 }),
      ]),
      machine("Workstation", [
        provider({ instanceId: "antigravity", email: "a2@example.com", fingerprint: FP_A1 }),
      ]),
      machine("Cluster", [provider({ instanceId: "antigravity", fingerprint: FP_A1 })]),
    ];
    expect(accountsOf(sharedFingerprint)).toContain("Cluster");

    const sharedAddress = [
      machine("Mac", [
        provider({ instanceId: "antigravity", email: "a1@example.com", fingerprint: FP_A1 }),
      ]),
      machine("Workstation", [
        provider({ instanceId: "antigravity", email: "a1@example.com", fingerprint: FP_A2 }),
      ]),
      machine("Cluster", [provider({ instanceId: "antigravity", fingerprint: FP_A2 })]),
    ];
    expect(accountsOf(sharedAddress)).toContain("Cluster");
  });

  it("leaves other credential fingerprints to their own accounts", () => {
    const opencode = (email?: string) =>
      provider({
        instanceId: "opencode",
        driver: "opencode",
        fingerprint: "workspace:w1",
        ...(email ? { email } : {}),
      });
    const machines = [
      machine("Mac", [opencode("a1@example.com")]),
      machine("Cluster", [opencode()]),
    ];
    expect(accountsOf(machines)).toEqual(["Cluster", "Mac"]);
  });
});
