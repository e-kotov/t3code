import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import type { ServerProvider } from "@t3tools/contracts/server";
import { describe, expect, it } from "vite-plus/test";

import { forkEmailFingerprint, forkQuotaAccountId } from "./forkAccountFingerprintEmail.ts";
import {
  collectLimitAccounts,
  collectProviderUsageLimits,
  type LimitPresentations,
} from "./usageLimits.ts";

const NOW = Date.parse("2026-12-12T19:30:00Z");

// SHA-256 of the lower-case addresses, computed outside this code (Python hashlib).
const FP_A1 =
  "antigravity-google-email:78877041d8d23c093922a072cdf7d1f5a5fe5db6171c043ac37da5a148f1a7f0";
const FP_A2 =
  "antigravity-google-email:c4b228f080c0be99244049b01635d6e1798d331c70a76a9b5e48f4390a72c210";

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

const collect = (machines: readonly Machine[]) =>
  collectLimitAccounts(new Map(machines) satisfies LimitPresentations);

// Each displayed account, named by the machines that reported it.
const accountsOf = (machines: readonly Machine[]) =>
  collect(machines)
    .map((account) =>
      account.environments
        .map((entry) => entry.label)
        .toSorted()
        .join("+"),
    )
    .toSorted();

describe("forkFingerprintEmailResolver", () => {
  it("hashes addresses as the server's quota identity does", () => {
    expect(forkEmailFingerprint(" A1@Example.com ")).toBe(FP_A1);
    expect(forkEmailFingerprint("a2@example.com")).toBe(FP_A2);
  });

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
      const emails = collect(order).map((account) => account.email?.toLowerCase());
      expect(emails.toSorted()).toEqual(["a1@example.com", "a2@example.com"]);
    }
  });

  it("keeps the old account's cached quota with that account after a sign-in switch", () => {
    // The switched machine still holds A1's quota, but its health check stamped A2's address.
    const switched = machine("Switched", [
      provider({ instanceId: "antigravity", email: "a2@example.com", fingerprint: FP_A1 }),
    ]);
    const unstamped = machine("Cluster", [
      provider({ instanceId: "antigravity", fingerprint: FP_A1 }),
    ]);
    const a2 = machine("Mac", [
      provider({ instanceId: "antigravity", email: "a2@example.com", fingerprint: FP_A2 }),
    ]);
    const a2Unfingerprinted = machine("Mac", [
      provider({ instanceId: "antigravity", email: "a2@example.com" }),
    ]);
    for (const order of permutations([switched, unstamped])) {
      expect(accountsOf(order)).toEqual(["Cluster+Switched"]);
    }
    for (const other of [a2, a2Unfingerprinted]) {
      for (const order of permutations([switched, unstamped, other])) {
        expect(accountsOf(order)).toEqual(["Cluster+Switched", "Mac"]);
      }
    }
  });

  it("never shows the new address on the old account's cached quota", () => {
    const switched = machine("Switched", [
      provider({ instanceId: "antigravity", email: "a2@example.com", fingerprint: FP_A1 }),
    ]);
    const a1 = machine("Workstation", [
      provider({ instanceId: "antigravity", email: "a1@example.com", fingerprint: FP_A1 }),
    ]);
    const a2 = machine("Mac", [
      provider({ instanceId: "antigravity", email: "a2@example.com", fingerprint: FP_A2 }),
    ]);
    const emailOf = (machines: readonly Machine[], label: string) =>
      collect(machines).find((account) =>
        account.environments.some((entry) => entry.label === label),
      )?.email;
    // The switched machine first, alone and before the machines that know each address.
    expect(emailOf([switched], "Switched")).toBeUndefined();
    for (const order of permutations([a1, a2])) {
      expect(emailOf([switched, ...order], "Switched")).toBe("a1@example.com");
      expect(emailOf([switched, ...order], "Mac")).toBe("a2@example.com");
    }
    // The machine's own report lists the reading without the address of another sign-in.
    const [own] = switched[1].serverConfig.providers;
    const report = collectProviderUsageLimits(own!.instanceId, [own!], [], NOW);
    expect(report?.accounts).toHaveLength(1);
    expect(report?.accounts[0]?.email).toBeUndefined();
    const [verified] = a1[1].serverConfig.providers;
    const verifiedReport = collectProviderUsageLimits(verified!.instanceId, [verified!], [], NOW);
    expect(verifiedReport?.accounts[0]?.email).toBe("a1@example.com");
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

describe("forkQuotaAccountId", () => {
  const driver = ProviderDriverKind.make("codex");

  it("names one account and workspace without storing the address", () => {
    const id = forkQuotaAccountId({ driver, email: "A1@example.com ", workspaceId: "one" });
    expect(id).toMatch(/^[0-9a-f]{64}$/);
    expect(forkQuotaAccountId({ driver, email: "a1@example.com", workspaceId: "one" })).toBe(id);
    for (const other of [
      { driver, email: "a2@example.com", workspaceId: "one" },
      { driver, email: "a1@example.com", workspaceId: "two" },
      { driver, email: "a1@example.com" },
      { driver: ProviderDriverKind.make("claudeAgent"), email: "a1@example.com" },
    ]) {
      expect(forkQuotaAccountId(other)).not.toBe(id);
    }
  });

  it("is undefined when nothing, or two different sign-ins, name the account", () => {
    expect(forkQuotaAccountId({ driver })).toBeUndefined();
    const switched = provider({ instanceId: "a", email: "a2@example.com", fingerprint: FP_A1 });
    const report = { driver: switched.driver, usageLimits: switched.usageLimits };
    expect(forkQuotaAccountId({ ...report, email: "a2@example.com" })).toBeUndefined();
    expect(forkQuotaAccountId({ ...report, email: "a1@example.com" })).toBe(
      forkQuotaAccountId(report),
    );
  });
});
