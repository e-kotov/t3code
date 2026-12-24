import type { ProviderQuotaPlanOverride } from "@t3tools/contracts/fork/forkQuotaPlan";
import type { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import type { ServerProviderUsageWindow } from "@t3tools/contracts/providerUsageLimits";

export interface ForkLimitPresentationTargetExtras {
  readonly _tag?: string | undefined;
}

export interface ForkLimitPresentationConfigExtras {
  readonly settings?:
    | {
        readonly providerInstances?:
          | Readonly<
              Record<
                ProviderInstanceId,
                { readonly quotaPlan?: ProviderQuotaPlanOverride | undefined }
              >
            >
          | undefined;
      }
    | undefined;
}

export const QUOTA_PLAN_CUSTOM_PRESET = "custom";

export interface QuotaPlanPreset {
  readonly id: string;
  readonly label: string;
  readonly weight: number;
}

const QUOTA_PLAN_PRESETS: ReadonlyMap<string, ReadonlyArray<QuotaPlanPreset>> = new Map([
  [
    "antigravity",
    [
      { id: "free", label: "Free", weight: 1 },
      { id: "ai-pro", label: "AI Pro", weight: 5 },
      { id: "ai-ultra", label: "AI Ultra", weight: 20 },
    ],
  ],
  [
    "codex",
    [
      { id: "plus", label: "ChatGPT Plus", weight: 1 },
      { id: "pro-100", label: "ChatGPT Pro 100", weight: 5 },
      { id: "pro-200", label: "ChatGPT Pro 200", weight: 20 },
    ],
  ],
  [
    "claudeAgent",
    [
      { id: "pro", label: "Pro", weight: 1 },
      { id: "max-5x", label: "Max 5x", weight: 5 },
      { id: "max-20x", label: "Max 20x", weight: 20 },
    ],
  ],
]);

export function quotaPlanPresetsForDriver(
  driver: ProviderDriverKind | string,
): ReadonlyArray<QuotaPlanPreset> {
  return QUOTA_PLAN_PRESETS.get(driver) ?? [];
}

export function formatQuotaWeight(weight: number): string {
  const rounded = Math.round(weight * 100) / 100;
  if (rounded > 0) return `${rounded}x`;
  const significant = Number(weight.toPrecision(2));
  const fixed = significant.toFixed(10).replace(/\.?0+$/, "");
  return `${fixed === "0" ? significant : fixed}x`;
}

export function resolveQuotaPlanOverride(
  driver: ProviderDriverKind | string,
  override: ProviderQuotaPlanOverride | undefined,
): { readonly label: string; readonly weight: number; readonly isCustom: boolean } | null {
  if (!override) return null;
  if (override.preset === QUOTA_PLAN_CUSTOM_PRESET) {
    const weight = override.weight;
    if (typeof weight !== "number" || !Number.isFinite(weight) || weight <= 0 || weight > 1000) {
      return null;
    }
    return { label: "Custom", weight, isCustom: true };
  }
  const preset = quotaPlanPresetsForDriver(driver).find((entry) => entry.id === override.preset);
  if (!preset) return null;
  return { label: preset.label, weight: preset.weight, isCustom: false };
}

export function resolvePoolMemberWeights<
  T extends {
    readonly account: {
      readonly driver: ProviderDriverKind;
      readonly quotaPlan?: ProviderQuotaPlanOverride | undefined;
    };
  },
>(
  members: readonly T[],
  kind: ServerProviderUsageWindow["kind"],
  defaultCapacity: (
    account: T["account"],
    kind: ServerProviderUsageWindow["kind"],
  ) => number | undefined,
): readonly number[] {
  const weightedWindow = kind === "session" || kind === "weekly";
  const overrides = members.map((member) =>
    weightedWindow
      ? resolveQuotaPlanOverride(member.account.driver, member.account.quotaPlan)?.weight
      : undefined,
  );
  if (overrides.some((weight) => weight !== undefined)) {
    return members.map(
      (member, index) => overrides[index] ?? defaultCapacity(member.account, kind) ?? 1,
    );
  }
  // One unknown plan makes the pool incomparable by plan, so every member then counts once.
  const capacities = members.map((member) => defaultCapacity(member.account, kind));
  return capacities.every((capacity) => capacity !== undefined) ? capacities : members.map(() => 1);
}

export function resolveForkLimitPlanWeights<
  Account extends Parameters<typeof resolvePoolMemberWeights>[0][number]["account"],
>(
  accounts: readonly Account[],
  kind: ServerProviderUsageWindow["kind"],
  defaultCapacity: (
    account: Account,
    kind: ServerProviderUsageWindow["kind"],
  ) => number | undefined,
): ReadonlyMap<Account, number> | null {
  const weights = resolvePoolMemberWeights(
    accounts.map((account) => ({ account })),
    kind,
    defaultCapacity,
  );
  if (weights.every((weight) => weight === weights[0])) return null;
  return new Map(accounts.map((account, index) => [account, weights[index]!]));
}

interface PreferenceCandidate<T> {
  readonly rank: number;
  readonly environmentId: string;
  readonly value: T;
}

function isPreferredCandidate<T>(
  next: PreferenceCandidate<T>,
  current: PreferenceCandidate<T> | undefined,
): boolean {
  if (!current) return true;
  if (next.rank !== current.rank) return next.rank < current.rank;
  return next.environmentId.localeCompare(current.environmentId) < 0;
}

// Primary environment wins over remotes; ties break by environment id so reconnects stay stable.
export function createAccountPreferencePicker() {
  const accents = new Map<string, PreferenceCandidate<string>>();
  const quotaPlans = new Map<string, PreferenceCandidate<ProviderQuotaPlanOverride | undefined>>();

  return {
    recordAccent(
      key: string,
      environmentId: string,
      isPrimary: boolean,
      accentColor: string | undefined,
    ) {
      const trimmed = accentColor?.trim();
      if (!trimmed) return;
      const candidate: PreferenceCandidate<string> = {
        rank: isPrimary ? 0 : 1,
        environmentId,
        value: trimmed,
      };
      if (isPreferredCandidate(candidate, accents.get(key))) {
        accents.set(key, candidate);
      }
    },
    recordQuotaPlan(
      key: string,
      environmentId: string,
      isPrimary: boolean,
      quotaPlan: ProviderQuotaPlanOverride | undefined,
    ) {
      // Primary Auto (undefined) is an explicit choice that overrides remote weights.
      if (!isPrimary && !quotaPlan) return;
      const candidate: PreferenceCandidate<ProviderQuotaPlanOverride | undefined> = {
        rank: isPrimary ? 0 : 1,
        environmentId,
        value: quotaPlan,
      };
      if (isPreferredCandidate(candidate, quotaPlans.get(key))) {
        quotaPlans.set(key, candidate);
      }
    },
    accent(key: string): string | undefined {
      return accents.get(key)?.value;
    },
    quotaPlan(key: string): ProviderQuotaPlanOverride | undefined {
      return quotaPlans.get(key)?.value;
    },
    recordNative(
      key: string,
      environmentId: string,
      presentation: {
        readonly entry: { readonly target: ForkLimitPresentationTargetExtras };
        readonly serverConfig: ForkLimitPresentationConfigExtras | null;
      },
      provider: {
        readonly instanceId: ProviderInstanceId;
        readonly accentColor?: string | undefined;
      },
    ) {
      const isPrimary = presentation.entry.target._tag === "PrimaryConnectionTarget";
      const instances = presentation.serverConfig?.settings?.providerInstances;
      const quotaPlan =
        instances && Object.hasOwn(instances, provider.instanceId)
          ? instances[provider.instanceId]?.quotaPlan
          : undefined;
      this.recordAccent(key, environmentId, isPrimary, provider.accentColor);
      this.recordQuotaPlan(key, environmentId, isPrimary, quotaPlan);
    },
  };
}

export function describeAccountQuotaPlan(account: {
  readonly driver: ProviderDriverKind;
  readonly plan?: string | undefined;
  readonly quotaPlan?: ProviderQuotaPlanOverride | undefined;
}): { readonly label: string; readonly weight: number | null; readonly isManual: boolean } | null {
  const override = resolveQuotaPlanOverride(account.driver, account.quotaPlan);
  if (override) {
    return { label: override.label, weight: override.weight, isManual: true };
  }
  if (account.plan) {
    return { label: account.plan, weight: null, isManual: false };
  }
  return null;
}
