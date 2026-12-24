import type { ProviderThreadId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ModelSelection } from "@t3tools/contracts/modelSelection";
import type {
  OrchestrationV2CacheHud,
  OrchestrationV2ProviderTurnTokenUsage,
  OrchestrationV2ThreadProjection,
} from "@t3tools/contracts/orchestrationV2";
import type { ProviderDriverKind } from "@t3tools/contracts/providerInstance";
import type { ThreadTokenUsageSnapshot } from "@t3tools/contracts/providerRuntime";
import type {
  ServerProviderUsageLimits,
  ServerProviderUsageWindow,
} from "@t3tools/contracts/providerUsageLimits";
import type { ServerProvider } from "@t3tools/contracts/server";
import * as DateTime from "effect/DateTime";

import { antigravityModelUsagePool, antigravityWindowUsagePool } from "./antigravityUsagePool.ts";
import { isNeonCacheModel } from "./threadCachePolicy.ts";
import { formatResetsIn } from "./usageLimitsCopy.ts";

// A user-selected freshness estimate, not a provider-reported retention guarantee.
const CODEX_BASELINE_MS = 60 * 60_000;
export const CODEX_WARM_MARGIN_MS = 5 * 60_000;
const NEON_CACHE_ESTIMATE_MS = 60 * 60_000;
// Antigravity can serve this selection from another model whose cache lifetime is unknown.
const NEON_ORCHESTRATOR_MODEL = "gemini-pro-orchestrator-neon";
// Pi's direct routes. Other providers can report the same usage fields with other lifetimes.
const PI_ANTHROPIC_MODEL = /^anthropic\//;
const PI_OPENAI_MODEL = /^openai(?:-api)?\//;
const PI_DEFAULT_MODEL = "default";
export const NEON_WARM_MARGIN_MS = 5 * 60_000;
export const LEGACY_CODEX_CACHE_WARM_AFTER_MINUTES = 55;

export interface CodexCacheWarmConfig {
  readonly environment?:
    | {
        readonly capabilities?:
          | {
              readonly codexCacheWarmAfter?: boolean | undefined;
            }
          | null
          | undefined;
      }
    | null
    | undefined;
  readonly settings?:
    | {
        readonly codexCacheWarmAfterMinutes: number;
      }
    | null
    | undefined;
}

/** Whether a connected server honors `codexCacheWarmAfterMinutes` instead of 55 minutes. */
export function supportsCodexCacheWarmAfter(
  config: CodexCacheWarmConfig | null | undefined,
): boolean {
  return config?.environment?.capabilities?.codexCacheWarmAfter === true;
}

/** Effective Codex warm interval for a server, falling back to 55 min on older servers. */
export function resolveCodexCacheWarmAfterMinutes(
  config: CodexCacheWarmConfig | null | undefined,
): number {
  return supportsCodexCacheWarmAfter(config) && config?.settings
    ? config.settings.codexCacheWarmAfterMinutes
    : LEGACY_CODEX_CACHE_WARM_AFTER_MINUTES;
}

interface NeonCacheWarmConfig {
  readonly environment?:
    | {
        readonly capabilities?: { readonly neonCacheWarming?: boolean | undefined } | undefined;
      }
    | null
    | undefined;
  readonly settings?: { readonly neonCacheWarmAfterMinutes: number } | null | undefined;
}

export function supportsNeonCacheWarming(config: NeonCacheWarmConfig | null | undefined): boolean {
  return config?.environment?.capabilities?.neonCacheWarming === true;
}

export function resolveNeonCacheWarmAfterMinutes(config: NeonCacheWarmConfig | null | undefined) {
  return supportsNeonCacheWarming(config) ? config?.settings?.neonCacheWarmAfterMinutes : undefined;
}

export function cacheHudSupportsWarming(hud: OrchestrationV2CacheHud | null | undefined): boolean {
  return (
    hud?.driver === "codex" ||
    hud?.driver === "claudeAgent" ||
    (hud?.driver === "antigravity" &&
      hud.basis === "estimated" &&
      // The orchestrator shows an estimate, but only plain Neon sessions can be kept warm.
      isNeonCacheModel(hud.usage.cacheScopeKey?.split(":").at(-1)))
  );
}

/** Estimated providers accept warm turns for five minutes after the selected idle time. */
export function cacheWarmWindowMs(
  hud: OrchestrationV2CacheHud,
  codexWarmAfterMinutes: number,
  neonWarmAfterMinutes?: number,
) {
  if (!cacheHudSupportsWarming(hud)) return undefined;
  if (hud.basis === "estimated") {
    if (hud.driver === "codex") return codexWarmAfterMinutes * 60_000 + CODEX_WARM_MARGIN_MS;
    if (hud.driver === "antigravity") {
      return neonWarmAfterMinutes === undefined
        ? undefined
        : neonWarmAfterMinutes * 60_000 + NEON_WARM_MARGIN_MS;
    }
  }
  return hud.ttlMs;
}

/** A turn's usage with the model that served it, which can differ from the selected one. */
export type CacheHudReport = OrchestrationV2ProviderTurnTokenUsage & {
  readonly servedModel?: string | undefined;
};

export function cacheHudTurnReports(
  turns: ReadonlyArray<
    Pick<
      OrchestrationV2ThreadProjection["providerTurns"][number],
      "providerThreadId" | "tokenUsage" | "model"
    >
  >,
  providerThreadId: ProviderThreadId,
): CacheHudReport[] {
  return turns.flatMap((turn) =>
    turn.providerThreadId === providerThreadId && turn.tokenUsage
      ? [{ ...turn.tokenUsage, servedModel: turn.model }]
      : [],
  );
}

function servedFromNeonCache(selected: string, served: string | undefined): boolean {
  return (
    isNeonCacheModel(selected) ||
    (selected === NEON_ORCHESTRATOR_MODEL && served === NEON_ORCHESTRATOR_MODEL)
  );
}

/** The model behind a Pi report. "default" names no model, so only a finished turn tells. */
function piReportModel(report: CacheHudReport, selected: string): string | undefined {
  return report.servedModel ?? (selected === PI_DEFAULT_MODEL ? undefined : selected);
}

/** Pi reports stored before they carried a scope key still name the model that served them. */
function isPiReportFromAnotherModel(report: CacheHudReport, selected: string): boolean {
  return (
    report.cacheScopeKey === undefined &&
    selected !== PI_DEFAULT_MODEL &&
    piReportModel(report, selected) !== selected
  );
}

function piCacheTtlMs(
  request: CacheHudReport,
  reports: ReadonlyArray<CacheHudReport>,
  selected: string,
): number | undefined {
  const model = piReportModel(request, selected);
  if (model === undefined) return undefined;
  if (PI_OPENAI_MODEL.test(model)) return CODEX_BASELINE_MS;
  if (!PI_ANTHROPIC_MODEL.test(model)) return undefined;
  return reports.findLast(
    (report) => report.promptCacheTtlMs !== undefined && piReportModel(report, selected) === model,
  )?.promptCacheTtlMs;
}

/** Derive one compact server-owned summary, not transcript data, for every client. */
export function deriveCacheHud(
  driver: ProviderDriverKind,
  reports: ReadonlyArray<CacheHudReport>,
  modelSelection: ModelSelection,
  compactedAt?: string | null,
): OrchestrationV2CacheHud | null {
  const scope = `${modelSelection.instanceId}:${modelSelection.model}`;
  const recent = [...reports]
    .sort((a, b) => Date.parse(a.updatedAt) - Date.parse(b.updatedAt))
    .slice(-64)
    .filter(
      (report) =>
        Number.isFinite(Date.parse(report.updatedAt)) &&
        (report.cacheScopeKey === undefined || report.cacheScopeKey === scope) &&
        !(driver === "pi" && isPiReportFromAnotherModel(report, modelSelection.model)),
    );
  const meaningful = recent.filter(
    (report) =>
      (report.inputTokens ?? 0) > 0 ||
      (report.cachedInputTokens ?? 0) > 0 ||
      (report.cacheCreationTokens ?? 0) > 0 ||
      (report.inputTokens === undefined && report.usedTokens > 0),
  );
  // Codex reports the compacted context with zero request counters. Its size is
  // current, but those zeros neither describe a cache miss nor refresh its clock.
  const context = recent.findLast((report) => report.usedTokens > 0) ?? meaningful.at(-1);
  if (!context) return null;
  const compactedAtMs = compactedAt != null ? Date.parse(compactedAt) : Number.NaN;
  const contextAtMs = Date.parse(context.updatedAt);
  const contextOnlyUsage = {
    usedTokens: context.usedTokens,
    ...(context.maxTokens === undefined ? {} : { maxTokens: context.maxTokens }),
    updatedAt: context.updatedAt,
  };
  // Usage before a completed compaction describes discarded context; same-instant usage is the
  // provider's own post-compaction report. Its cache counts are dropped with the old prefix.
  if (compactedAt != null && compactedAtMs > contextAtMs) {
    return { driver, usage: contextOnlyUsage, basis: "unknown", compactedAt };
  }
  const rawRequest = meaningful.at(-1);
  const servedRequest =
    rawRequest !== undefined &&
    Number.isFinite(compactedAtMs) &&
    contextAtMs > compactedAtMs &&
    Date.parse(rawRequest.updatedAt) < compactedAtMs
      ? undefined
      : rawRequest;
  if (!servedRequest) return { driver, usage: contextOnlyUsage, basis: "unknown" };
  const { servedModel, ...request } = servedRequest;
  const usage = { ...request, ...contextOnlyUsage, updatedAt: request.updatedAt };
  if (driver === "claudeAgent") {
    // A cache-only read refreshes the lifetime previously written by this
    // provider thread. Persisted reports retain it across process restarts.
    const reported = meaningful.findLast(
      (report) => report.promptCacheTtlMs !== undefined,
    )?.promptCacheTtlMs;
    return reported === undefined
      ? { driver, usage, basis: "unknown" }
      : { driver, usage, ttlMs: reported, basis: "reported" };
  }
  if (driver === "codex") return { driver, usage, ttlMs: CODEX_BASELINE_MS, basis: "estimated" };
  if (
    driver === "antigravity" &&
    servedFromNeonCache(modelSelection.model, servedModel) &&
    request.cacheScopeKey === scope
  ) {
    return { driver, usage, ttlMs: NEON_CACHE_ESTIMATE_MS, basis: "estimated" };
  }
  if (driver === "pi" && request.cacheScopeKey === scope) {
    // Pi can refresh an idle cache without telling T3, so even a reported lifetime is an estimate.
    const ttlMs = piCacheTtlMs(servedRequest, meaningful, modelSelection.model);
    if (ttlMs !== undefined) return { driver, usage, ttlMs, basis: "estimated" };
  }
  return { driver, usage, basis: "unknown" };
}

export function reportFromContextUsage(
  contextUsage: ThreadTokenUsageSnapshot,
  updatedAt: string,
): OrchestrationV2ProviderTurnTokenUsage {
  return {
    usedTokens: contextUsage.usedTokens,
    ...(contextUsage.maxTokens !== undefined ? { maxTokens: contextUsage.maxTokens } : {}),
    ...(contextUsage.inputTokens !== undefined ? { inputTokens: contextUsage.inputTokens } : {}),
    ...(contextUsage.cachedInputTokens !== undefined
      ? { cachedInputTokens: contextUsage.cachedInputTokens }
      : {}),
    updatedAt,
  };
}

type CacheHudCompactionItem = {
  readonly type: string;
  readonly status: string;
  readonly runId?: string | null | undefined;
  readonly providerThreadId?: ProviderThreadId | null | undefined;
  readonly completedAt?: DateTime.Utc | null | undefined;
  readonly updatedAt?: DateTime.Utc | null | undefined;
};

export function latestCompletedCompactionAt(
  projection: {
    readonly visibleTurnItems?:
      | ReadonlyArray<{ readonly item: CacheHudCompactionItem }>
      | undefined;
    readonly turnItems?: ReadonlyArray<CacheHudCompactionItem> | undefined;
    readonly runs?: ReadonlyArray<{ readonly id: string; readonly status: string }> | undefined;
  },
  providerThreadId: ProviderThreadId,
): string | null {
  const items =
    projection.visibleTurnItems !== undefined
      ? projection.visibleTurnItems.map((entry) => entry.item)
      : projection.turnItems;
  if (items === undefined || items.length === 0) return null;
  const rolledBackRunIds =
    projection.visibleTurnItems !== undefined || projection.runs === undefined
      ? null
      : new Set(projection.runs.filter((run) => run.status === "rolled_back").map((run) => run.id));
  let latest: string | null = null;
  let latestMs = Number.NEGATIVE_INFINITY;
  for (const item of items) {
    if (item.type !== "compaction" || item.status !== "completed") continue;
    if (item.providerThreadId != null && item.providerThreadId !== providerThreadId) continue;
    if (rolledBackRunIds !== null && item.runId != null && rolledBackRunIds.has(item.runId)) {
      continue;
    }
    const at = item.completedAt ?? item.updatedAt;
    if (at == null) continue;
    const iso = DateTime.formatIso(at);
    const ms = Date.parse(iso);
    if (Number.isFinite(ms) && ms >= latestMs) {
      latest = iso;
      latestMs = ms;
    }
  }
  return latest;
}

// Focused subagent usage arrives through the detail stream, bypassing shell refreshes.
export function focusedCacheHud(
  fallback: OrchestrationV2CacheHud | null | undefined,
  projection:
    | {
        readonly thread: Pick<
          OrchestrationV2ThreadProjection["thread"],
          "activeProviderThreadId" | "modelSelection"
        >;
        readonly providerThreads: ReadonlyArray<
          Pick<OrchestrationV2ThreadProjection["providerThreads"][number], "id" | "driver"> & {
            readonly contextUsage?: OrchestrationV2ThreadProjection["providerThreads"][number]["contextUsage"];
            readonly updatedAt?: OrchestrationV2ThreadProjection["providerThreads"][number]["updatedAt"];
          }
        >;
        readonly providerTurns: ReadonlyArray<
          Pick<
            OrchestrationV2ThreadProjection["providerTurns"][number],
            "providerThreadId" | "tokenUsage" | "model"
          >
        >;
        readonly visibleTurnItems?:
          | ReadonlyArray<{ readonly item: CacheHudCompactionItem }>
          | undefined;
        readonly turnItems?: ReadonlyArray<CacheHudCompactionItem> | undefined;
        readonly runs?: ReadonlyArray<{ readonly id: string; readonly status: string }> | undefined;
      }
    | null
    | undefined,
): OrchestrationV2CacheHud | null {
  if (!projection) return fallback ?? null;
  const provider = projection.providerThreads.find(
    (entry) => entry.id === projection.thread.activeProviderThreadId,
  );
  if (!provider) return null;
  const turnReports = cacheHudTurnReports(projection.providerTurns, provider.id);
  const reports =
    turnReports.length > 0
      ? turnReports
      : provider.contextUsage && provider.updatedAt
        ? [reportFromContextUsage(provider.contextUsage, DateTime.formatIso(provider.updatedAt))]
        : [];
  return deriveCacheHud(
    provider.driver,
    reports,
    projection.thread.modelSelection,
    latestCompletedCompactionAt(projection, provider.id),
  );
}

function formatHudTokens(value: number) {
  if (value < 1000) return String(Math.round(value));
  if (value < 1_000_000) return `${Math.round(value / 1000)}k`;
  return `${Math.round(value / 1_000_000)}m`;
}

const AFTER_COMPACTION_NOTE = "updates after next reply";

export function presentCacheHud(hud: OrchestrationV2CacheHud, nowMs: number) {
  const { usage } = hud;
  if (hud.compactedAt !== undefined) {
    return {
      state: "cold" as const,
      cacheText: "❄ compacted",
      contextText: `was ${formatHudTokens(usage.usedTokens)}`,
      contextNote: AFTER_COMPACTION_NOTE,
      contextPercentage: null,
      description: `Context compacted. Context tokens before compaction: ${usage.usedTokens}. The new size and cache use appear after the next reply.`,
      remainingMs: null,
    };
  }
  const cached = usage.cachedInputTokens;
  const remainingMs =
    hud.ttlMs === undefined ? null : Math.max(0, Date.parse(usage.updatedAt) + hud.ttlMs - nowMs);
  const observedCold = cached === 0 && (usage.cacheCreationTokens ?? 0) === 0;
  const estimateElapsed = hud.basis === "estimated" && remainingMs === 0;
  const state = observedCold
    ? "cold"
    : estimateElapsed ||
        remainingMs === null ||
        (cached === undefined && !usage.cacheCreationTokens)
      ? "unknown"
      : remainingMs === 0
        ? "cold"
        : remainingMs <= 300_000
          ? "expiring"
          : "hot";
  const percentage =
    usage.inputTokens && cached !== undefined
      ? Math.min(100, Math.round((cached / usage.inputTokens) * 100))
      : null;
  // oxlint-disable-next-line effecttsgo/global-date -- Format the React HUD in the device local timezone.
  const expiry = new Date(Date.parse(usage.updatedAt) + (hud.ttlMs ?? 0));
  const clock = `${String(expiry.getHours()).padStart(2, "0")}:${String(expiry.getMinutes()).padStart(2, "0")}`;
  const tokens = cached === undefined ? "⇣?" : `⇣${formatHudTokens(cached)}`;
  const cacheText =
    state === "cold"
      ? `❄ ${tokens}`
      : state === "unknown"
        ? `? ${percentage === null ? "" : `${percentage}% `}${tokens}`
        : `${state === "expiring" ? "⏰ " : ""}~${clock} ${percentage === null ? "" : `${percentage}% `}${tokens}`;
  const max = usage.maxTokens;
  const contextText = `${formatHudTokens(usage.usedTokens)}/${max ? formatHudTokens(max) : "?"}`;
  const contextPercentage = max ? Math.min(100, Math.round((usage.usedTokens / max) * 100)) : null;
  const description = `Context tokens: ${usage.usedTokens}/${max ?? "unknown"}${contextPercentage === null ? "" : ` (${contextPercentage}%)`}. Last-request cached tokens: ${cached ?? "unknown"}${percentage === null ? "" : ` (${percentage}%)`}.${usage.cacheCreationTokens === undefined ? "" : ` Cache-write tokens: ${usage.cacheCreationTokens}.`} Cache expiry${remainingMs === null ? "" : ` at ${clock} (device local time)`} is an estimate${hud.basis === "reported" ? " based on Claude's reported lifetime" : hud.basis === "estimated" ? ` using an assumed ${hud.ttlMs === 60 * 60_000 ? "one-hour" : `${Math.round((hud.ttlMs ?? 0) / 60_000)}-minute`} window` : "; lifetime is unknown"}. Prefix changes and eviction can make it cold earlier.`;
  return {
    state,
    cacheText,
    contextText,
    contextNote: null,
    contextPercentage,
    description,
    remainingMs,
  };
}

function formatRemaining(ms: number) {
  const minutes = Math.ceil(ms / 60_000);
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return rest === 0 ? `${minutes / 60} h` : `${Math.floor(minutes / 60)} h ${rest} min`;
}

/** Spelled-out cache, last-request and context lines for hover cards; the
 * compact HUD shows the same facts as `~09:36 100% ⇣123k`. */
export function describeCacheHud(hud: OrchestrationV2CacheHud, nowMs: number) {
  const view = presentCacheHud(hud, nowMs);
  const { usage } = hud;
  if (hud.compactedAt !== undefined) {
    return {
      state: view.state,
      cache: "Compacted · most of the old cache no longer applies",
      lastRequest: null,
      context: `Context ${view.contextText} · ${view.contextNote}`,
    };
  }
  // oxlint-disable-next-line effecttsgo/global-date -- Format the hover card in the device local timezone.
  const expiry = new Date(Date.parse(usage.updatedAt) + (hud.ttlMs ?? 0));
  const clock = `${String(expiry.getHours()).padStart(2, "0")}:${String(expiry.getMinutes()).padStart(2, "0")}`;
  const cache =
    view.state === "unknown"
      ? view.remainingMs === 0
        ? "Cache status unknown · estimate elapsed"
        : "Cache lifetime unknown"
      : view.state === "cold"
        ? view.remainingMs === 0 && hud.basis === "reported"
          ? `Cache expired at ~${clock}`
          : "Cache missed on the last request"
        : `Cache until ~${clock} · ${formatRemaining(view.remainingMs ?? 0)} left${hud.basis === "estimated" ? " (estimate)" : ""}`;
  const cached = usage.cachedInputTokens;
  const hitPercentage =
    usage.inputTokens && cached !== undefined
      ? Math.min(100, Math.round((cached / usage.inputTokens) * 100))
      : null;
  const written = usage.cacheCreationTokens
    ? ` · ${formatHudTokens(usage.cacheCreationTokens)} written`
    : "";
  const lastRequest =
    cached === undefined
      ? null
      : hitPercentage === null
        ? `Last request: ${formatHudTokens(cached)} from cache${written}`
        : `Last request: ${hitPercentage}% from cache (${formatHudTokens(cached)})${written}`;
  const context = usage.maxTokens
    ? `Context ${formatHudTokens(usage.usedTokens)} of ${formatHudTokens(usage.maxTokens)} · ${view.contextPercentage}%`
    : `Context ${formatHudTokens(usage.usedTokens)}`;
  return { state: view.state, cache, lastRequest, context };
}

/** Subscription bars are private until provider usage access is granted. */
export function cacheHudUsageWindows(limits: ServerProviderUsageLimits | undefined) {
  return limits?.needsUsageAccess ? undefined : limits?.windows;
}

export function cacheHudQuotaForModel(
  provider: Pick<ServerProvider, "driver" | "usageLimits"> | null | undefined,
  model: string | null,
):
  | { readonly windows: readonly ServerProviderUsageWindow[]; readonly poolLabel?: string }
  | undefined {
  const windows = cacheHudUsageWindows(provider?.usageLimits);
  if (!windows?.length) return undefined;
  if (provider?.driver !== "antigravity") return { windows };

  const pool = antigravityModelUsagePool(model);
  if (!pool) return undefined;
  return {
    windows: windows.filter((window) => antigravityWindowUsagePool(window.id) === pool),
    poolLabel: pool === "gemini" ? "Gemini" : "Claude / GPT",
  };
}

/** Spelled-out subscription limits for hover cards, e.g.
 * `5-hour limit: 98% left · resets in 2h 21m` and `Weekly · Fable: 93% left`. */
export function describeUsageWindows(
  windows: ReadonlyArray<ServerProviderUsageWindow> | undefined,
  nowMs: number,
) {
  return (windows ?? [])
    .filter((window) => window.kind === "session" || window.kind === "weekly")
    .map((window) => {
      const label =
        window.kind === "session" && window.windowDurationMins === 300
          ? "5-hour limit"
          : window.label;
      const remaining = Math.max(0, 100 - Math.round(window.usedPercent));
      const resets = formatResetsIn(window, nowMs);
      return {
        id: window.id,
        text: `${label}: ${remaining}% left${resets ? ` · ${resets.toLowerCase()}` : ""}`,
      };
    });
}

function threadWarmWindowMs(
  thread: {
    readonly cacheHud?: OrchestrationV2CacheHud | null | undefined;
    readonly archivedAt: string | null;
  },
  codexWarmAfterMinutes: number,
  neonWarmAfterMinutes?: number,
): { readonly updatedAtMs: number; readonly windowMs: number } | null {
  const hud = thread.cacheHud;
  const windowMs = hud
    ? cacheWarmWindowMs(hud, codexWarmAfterMinutes, neonWarmAfterMinutes)
    : undefined;
  if (
    thread.archivedAt !== null ||
    !hud ||
    (hud.usage.cachedInputTokens ?? 0) + (hud.usage.cacheCreationTokens ?? 0) <= 0 ||
    windowMs === undefined
  ) {
    return null;
  }
  const updatedAtMs = Date.parse(hud.usage.updatedAt);
  return Number.isFinite(updatedAtMs) ? { updatedAtMs, windowMs } : null;
}

/** Conversations inside a supported warm window whose last request reused or wrote cache. */
export function hotCacheThreadIds(
  threads: ReadonlyArray<{
    readonly id: ThreadId;
    readonly cacheHud?: OrchestrationV2CacheHud | null | undefined;
    readonly archivedAt: string | null;
  }>,
  nowMs: number,
  codexWarmAfterMinutes: number,
  neonWarmAfterMinutes?: number,
): ThreadId[] {
  return threads
    .filter((thread) => {
      const window = threadWarmWindowMs(thread, codexWarmAfterMinutes, neonWarmAfterMinutes);
      return window !== null && nowMs - window.updatedAtMs < window.windowMs;
    })
    .map((thread) => thread.id);
}

/** Earliest future cache-warm expiry (`> afterMs`) among eligible warm threads. */
export function nextCacheWarmExpiry(
  threads: ReadonlyArray<{
    readonly cacheHud?: OrchestrationV2CacheHud | null | undefined;
    readonly archivedAt: string | null;
  }>,
  afterMs: number,
  codexWarmAfterMinutes: number,
  neonWarmAfterMinutes?: number,
): number | null {
  let earliest: number | null = null;
  for (const thread of threads) {
    const window = threadWarmWindowMs(thread, codexWarmAfterMinutes, neonWarmAfterMinutes);
    if (window === null) continue;
    const expiry = window.updatedAtMs + window.windowMs;
    if (Number.isFinite(expiry) && expiry > afterMs && (earliest === null || expiry < earliest)) {
      earliest = expiry;
    }
  }
  return earliest;
}

/** Whether warming is on for all, none or some of the given conversations. */
export function cacheWarmingState(
  threadIds: ReadonlyArray<ThreadId>,
  sessions: Readonly<Record<string, boolean>> | undefined,
): "on" | "off" | "mixed" {
  const enabledCount = threadIds.filter((id) => sessions?.[id] === true).length;
  if (enabledCount === 0) return "off";
  return enabledCount === threadIds.length ? "on" : "mixed";
}

/** One timer per surface, waking only at the warning and expiry boundaries. */
export function createCacheHudClock(
  isActive: () => boolean,
  observeActivity: (refresh: () => void) => () => void,
) {
  const listeners = new Map<() => void, number>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopObserving: (() => void) | undefined;
  const nextWake = (expiry: number, now: number) =>
    expiry - 300_000 > now ? expiry - 300_000 : expiry > now ? expiry : null;
  function schedule() {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    if (!isActive()) return;
    // oxlint-disable-next-line effecttsgo/global-date -- React external-store boundaries use wall-clock milliseconds.
    const now = Date.now();
    let earliest = Infinity;
    for (const expiry of listeners.values()) {
      const wake = nextWake(expiry, now);
      if (wake !== null) earliest = Math.min(earliest, wake);
    }
    if (Number.isFinite(earliest)) {
      // oxlint-disable-next-line effecttsgo/global-timers -- One foreground timer feeds synchronous React external-store subscribers.
      timer = setTimeout(
        () => {
          // Snapshots are stable phases; only rows crossing a boundary redraw.
          for (const listener of listeners.keys()) listener();
          schedule();
        },
        Math.min(earliest - now, 2_147_483_647),
      );
    }
  }
  function refresh() {
    for (const listener of listeners.keys()) listener();
    schedule();
  }
  return (expiry: number, listener: () => void) => {
    listeners.set(listener, expiry);
    if (listeners.size === 1) stopObserving = observeActivity(refresh);
    schedule();
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) {
        stopObserving?.();
        stopObserving = undefined;
      }
      schedule();
    };
  };
}

/** Cache each phase so React redraws only when the displayed state changes. */
export function createCacheHudSnapshot(hud: OrchestrationV2CacheHud | null | undefined) {
  let current: ReturnType<typeof presentCacheHud> | null = null;
  return () => {
    if (!hud) return null;
    // oxlint-disable-next-line effecttsgo/global-date -- React reads this synchronous external-store snapshot.
    const next = presentCacheHud(hud, Date.now());
    if (current?.state !== next.state) current = next;
    return current;
  };
}
