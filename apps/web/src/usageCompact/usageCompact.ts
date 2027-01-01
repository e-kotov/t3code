import {
  collectHttpQuotaSources,
  displayLimitWindows,
  remainingPercent,
  type LimitAccount,
  type LimitPoolWindow,
} from "@t3tools/shared/usageLimits";
import { collectStableLimitPools } from "@t3tools/shared/forkStableAccountOrder";
import { blockingHttpQuotaWindow } from "@t3tools/shared/forkQuotaAvailability";
import {
  desktopQuotaDisplayOptions,
  positiveQuotaRemainder,
  positiveTightest,
} from "./quotaDisplay";

export type CompactHttpQuotaSource = ReturnType<typeof collectHttpQuotaSources>[number];

const PROVIDERS = [
  { driver: "codex", label: "Codex", shortLabel: "Codex" },
  { driver: "claudeAgent", label: "Claude", shortLabel: "Claude" },
  { driver: "antigravity", label: "Antigravity", shortLabel: "agy" },
] as const;

export const COMPACT_USAGE_DRIVERS = PROVIDERS.map((provider) => provider.driver);

export interface CompactUsageBar {
  readonly label: string;
  readonly remaining: number;
  readonly blocked?: true;
  readonly positiveRemainder?: true;
}

function isArgonModel(model?: string | null | undefined): boolean {
  return typeof model === "string" && model.toLowerCase().includes("argon");
}

function isProxyModel(model?: string | null | undefined): boolean {
  if (typeof model !== "string") return false;
  const lower = model.toLowerCase();
  return lower.startsWith("claude-") || lower.startsWith("gpt-");
}

function isFableModel(model?: string | null | undefined): boolean {
  return typeof model === "string" && model.toLowerCase().includes("fable");
}

function isArgonWindow(w: LimitPoolWindow): boolean {
  return w.id.toLowerCase().includes("argon") || w.label.toLowerCase().includes("argon");
}

function isProxyWindow(w: LimitPoolWindow): boolean {
  const text = `${w.id} ${w.label}`.toLowerCase();
  return (
    text.includes("proxy") ||
    text.includes("3p") ||
    text.includes("third-party") ||
    text.includes("claude") ||
    text.includes("gpt")
  );
}

function isFableWindow(w: LimitPoolWindow): boolean {
  return w.id.toLowerCase().includes("fable") || w.label.toLowerCase().includes("fable");
}

function isPrimaryGeminiWindow(w: LimitPoolWindow): boolean {
  return !isArgonWindow(w) && !isProxyWindow(w);
}

function antigravityWindowOrder(window: LimitPoolWindow): number {
  if (isPrimaryGeminiWindow(window)) return 0;
  return isProxyWindow(window) ? 1 : 2;
}

function selectRelevantWindows(
  windows: readonly LimitPoolWindow[],
  driver: string,
  activeModel?: string | null | undefined,
): readonly LimitPoolWindow[] {
  if (driver === "antigravity") {
    if (isArgonModel(activeModel)) {
      return windows.filter(isArgonWindow);
    }
    if (isProxyModel(activeModel)) {
      return windows.filter(isProxyWindow);
    }
    const primary = windows.filter(isPrimaryGeminiWindow);
    return primary.length > 0 ? primary : windows;
  }
  if (driver === "claudeAgent") {
    if (isFableModel(activeModel)) {
      const fable = windows.filter(isFableWindow);
      if (fable.length === 0) return [];
      return windows.filter((w) => w.kind === "session" || isFableWindow(w));
    }
    const standard = windows.filter((w) => !isFableWindow(w));
    return standard.length > 0 ? standard : windows;
  }
  return windows;
}

export function compactUsage(
  accounts: readonly LimitAccount[],
  now: number,
  drivers?: ReadonlySet<string>,
  activeModel?: string | null | undefined,
  activeDriver?: string | null | undefined,
) {
  const pools = collectStableLimitPools(
    accounts.filter((account) => !account.limits.unavailable),
    now,
    desktopQuotaDisplayOptions,
  );
  const shown = PROVIDERS.filter((provider) => !drivers || drivers.has(provider.driver));
  return shown.map((provider) => {
    const pool = pools.find((candidate) => candidate.driver === provider.driver);
    const windows = pool ? displayLimitWindows(pool) : [];
    const quotaWindows = windows.filter(
      (window) => provider.driver !== "claudeAgent" || window.id !== "monthly_spend",
    );

    const isDriverMatch =
      !activeDriver ||
      activeDriver === provider.driver ||
      (provider.driver === "claudeAgent" &&
        (activeDriver === "anthropic" || activeDriver === "claude"));
    const effectiveModel = isDriverMatch ? activeModel : null;

    const isExplicit =
      isArgonModel(effectiveModel) || isProxyModel(effectiveModel) || isFableModel(effectiveModel);

    const relevantQuotaWindows = selectRelevantWindows(
      quotaWindows,
      provider.driver,
      effectiveModel,
    );

    const headlineWindows =
      isExplicit && relevantQuotaWindows.length === 0
        ? []
        : relevantQuotaWindows.length > 0
          ? relevantQuotaWindows
          : quotaWindows.length > 0
            ? quotaWindows
            : windows;

    const tightest = (kind: LimitPoolWindow["kind"]) => {
      const matching = headlineWindows.filter((window) => window.kind === kind);
      return matching.length === 0
        ? null
        : Math.max(0, Math.min(100, Math.min(...matching.map((w) => w.remainingPercent))));
    };
    const session = tightest("session");
    const weekly = tightest("weekly");
    const monthly = session === null && weekly === null ? tightest("monthly") : null;
    const bar = (
      label: string,
      remaining: number,
      kind: LimitPoolWindow["kind"],
    ): CompactUsageBar => {
      const matching = headlineWindows.filter((window) => window.kind === kind);
      const members = matching.flatMap((window) =>
        window.currentMembers.length ? window.currentMembers : window.members,
      );
      return {
        label,
        remaining,
        ...(positiveTightest(matching, remaining) ? { positiveRemainder: true as const } : {}),
        ...(members.length > 0 && members.every((member) => member.blockedBy !== undefined)
          ? { blocked: true as const }
          : {}),
      };
    };
    const bars: CompactUsageBar[] = [
      ...(session === null ? [] : [bar("5h", session, "session")]),
      ...(weekly === null ? [] : [bar("w", weekly, "weekly")]),
      ...(monthly === null ? [] : [bar("mo", monthly, "monthly")]),
    ];

    const remaining =
      headlineWindows.length === 0
        ? null
        : Math.max(0, Math.min(100, Math.min(...headlineWindows.map((w) => w.remainingPercent))));

    return {
      ...provider,
      accounts: pool?.accounts ?? [],
      windows:
        provider.driver === "antigravity"
          ? windows.toSorted(
              (left, right) => antigravityWindowOrder(left) - antigravityWindowOrder(right),
            )
          : windows,
      remaining,
      ...(positiveTightest(headlineWindows, remaining) ? { positiveRemainder: true as const } : {}),
      bars,
    };
  });
}

const HTTP_BAR_ORDER = ["1h", "5h", "d", "w", "mo"] as const;

function httpBarTag(window: {
  readonly id: string;
  readonly kind: "session" | "weekly" | "monthly" | "other";
}): (typeof HTTP_BAR_ORDER)[number] | null {
  const id = window.id.toLowerCase();
  if (id === "hour" || id === "hourly") return "1h";
  if (id === "day" || id === "daily") return "d";
  if (window.kind === "session") return "5h";
  if (window.kind === "weekly") return "w";
  if (window.kind === "monthly") return "mo";
  return null;
}

export function compactHttpQuotas(sources: readonly CompactHttpQuotaSource[], now: number) {
  return sources.flatMap((source) =>
    (source.quotaAccounts ?? []).map((account) => {
      const windows = account.windows.map((window) => {
        const parsed = window.resetsAt === undefined ? Number.NaN : Date.parse(window.resetsAt);
        const blocker = blockingHttpQuotaWindow(
          source,
          account,
          window,
          now,
          desktopQuotaDisplayOptions,
        );
        const expired =
          !!blocker &&
          Number.isFinite(parsed) &&
          parsed <= Math.max(now, Date.parse(source.checkedAt));
        return {
          id: window.id,
          kind: window.kind,
          label: window.label,
          remainingPercent: remainingPercent(window),
          resetAt: Number.isFinite(parsed) ? parsed : null,
          ...(positiveQuotaRemainder(window) ? { positiveRemainder: true as const } : {}),
          ...(expired ? { shortReadingExpired: true as const } : {}),
          ...(blocker
            ? { blockedBy: blocker.label, blockedUntil: Date.parse(blocker.resetsAt!) }
            : {}),
        };
      });

      const effectiveWindows = windows.map((window) => ({
        ...window,
        remainingPercent: window.blockedBy ? 0 : window.remainingPercent,
        positiveRemainder: !window.blockedBy && window.positiveRemainder === true,
      }));
      const tightestByTag = new Map<(typeof HTTP_BAR_ORDER)[number], number>();
      for (const window of windows) {
        const tag = httpBarTag(window);
        if (tag === null) continue;
        const previous = tightestByTag.get(tag);
        const effective = window.blockedBy ? 0 : window.remainingPercent;
        tightestByTag.set(tag, previous === undefined ? effective : Math.min(previous, effective));
      }
      const bars: CompactUsageBar[] = HTTP_BAR_ORDER.flatMap((tag) => {
        const value = tightestByTag.get(tag);
        return value === undefined
          ? []
          : [
              {
                label: tag,
                remaining: value,
                ...(positiveTightest(
                  effectiveWindows.filter((w) => httpBarTag(w) === tag),
                  value,
                )
                  ? { positiveRemainder: true as const }
                  : {}),
                ...(windows.filter((w) => httpBarTag(w) === tag).every((w) => w.blockedBy)
                  ? { blocked: true as const }
                  : {}),
              },
            ];
      }).slice(0, 2);

      const remaining =
        bars.length > 0
          ? Math.min(...bars.map((bar) => bar.remaining))
          : windows.length > 0
            ? Math.min(...windows.map((window) => window.remainingPercent))
            : null;

      return {
        key: `${source.key}:${account.id}`,
        label: account.label,
        sourceLabel: source.label,
        checkedAt: source.checkedAt,
        windows,
        bars,
        remaining,
        ...(positiveTightest(
          bars.length > 0
            ? bars.map((bar) => ({
                remainingPercent: bar.remaining,
                positiveRemainder: bar.positiveRemainder === true,
              }))
            : effectiveWindows,
          remaining,
        )
          ? { positiveRemainder: true as const }
          : {}),
      };
    }),
  );
}

/** Bar fill for a remaining-quota percentage: green, amber at 25% or less, red at 10% or less. */
export function quotaFillClass(remaining: number): string {
  return remaining <= 10 ? "bg-destructive" : remaining <= 25 ? "bg-warning" : "bg-success";
}

function compactCount(value: number): string {
  if (value < 1000) return String(value);
  if (value < 10_000) return `${Math.round(value / 100) / 10}k`;
  if (value < 1_000_000) return `${Math.round(value / 1000)}k`;
  return `${Math.round(value / 100_000) / 10}M`;
}

/** Shortens request counts such as "Day (1517/1600)" to "Day (1.5k/1.6k)" for narrow rows. */
export function compactCountLabel(label: string): string {
  return label.replace(
    /\b(\d+)\/(\d+)\b/g,
    (_match, left: string, right: string) =>
      `${compactCount(Number(left))}/${compactCount(Number(right))}`,
  );
}

function compactFamilyTitle(raw: string): string {
  if (/^claude\s+(?:and|&)\s+gpt(?:\s+models)?$/i.test(raw)) {
    // oxlint-disable-next-line t3code/no-untranslated-copy -- model family name stays English
    return "Claude/GPT";
  }
  return raw;
}

/** Group consecutive windows whose labels share a model family prefix. */
export function groupUsageWindows<T extends { readonly id?: string; readonly label: string }>(
  windows: readonly T[],
) {
  const groups: Array<{
    title: string | null;
    rows: Array<{ label: string; window: T }>;
  }> = [];
  for (const window of windows) {
    const split = window.label.indexOf(" · ");
    let title: string | null = null;
    let label = window.label;
    if (split > 0) {
      title = compactFamilyTitle(window.label.slice(0, split));
      label = window.label.slice(split + 3);
    } else {
      const suffixed = window.label.match(/^(.+?)\s+(session|weekly|5-hour)$/i);
      if (suffixed) {
        const suffix = suffixed[2]!;
        title = compactFamilyTitle(suffixed[1]!.trim());
        label = suffix.charAt(0).toUpperCase() + suffix.slice(1);
      }
    }
    const last = groups.at(-1);
    if (last && last.title === title) last.rows.push({ label, window });
    else groups.push({ title, rows: [{ label, window }] });
  }
  if (groups.length > 1) {
    for (const group of groups) {
      if (group.title !== null) continue;
      if (group.rows.every((row) => row.window.id?.startsWith("gemini-"))) {
        group.title = "Gemini";
      }
    }
  }
  return groups;
}
