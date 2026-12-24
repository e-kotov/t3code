import { useGT, useMessages } from "gt-react";
import { useSyncExternalStore } from "react";
import type { OrchestrationV2CacheHud } from "@t3tools/contracts/orchestrationV2";
import type { ServerProviderUsageWindow } from "@t3tools/contracts/providerUsageLimits";
import { formatResetsIn } from "@t3tools/shared/usageLimitsCopy";
import { useNowMinute } from "../../hooks/useNowMinute";
import { useNowAfter } from "../../hooks/useDeadline";
import {
  type cacheHudQuotaForModel,
  createCacheHudClock,
  createCacheHudSnapshot,
} from "@t3tools/shared/cacheHud";
import type { ReactNode } from "react";
import { ComposerBanner } from "./ComposerBanner";

const subscribe = createCacheHudClock(
  () => document.visibilityState === "visible",
  (refresh) => {
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  },
);

export function CacheHud(props: {
  hud: OrchestrationV2CacheHud | null | undefined;
  compact?: boolean;
  quota?: ReturnType<typeof cacheHudQuotaForModel>;
}) {
  const hud = props.hud;
  const view = useCacheHudView(hud);
  const usageWindows =
    props.quota?.windows.filter(
      (window) => window.kind === "session" || window.kind === "weekly",
    ) ?? [];
  if (!view && usageWindows.length === 0) return null;
  if (!view) {
    return (
      <HudTab>
        <span className="min-w-0 flex-1" />
        <UsageWindows windows={usageWindows} poolLabel={props.quota?.poolLabel} />
      </HudTab>
    );
  }
  const color =
    view.state === "expiring"
      ? "text-warning-foreground font-semibold"
      : view.state === "cold" || view.state === "unknown"
        ? "text-secondary-label"
        : "text-foreground";
  const content = (
    <span className={`truncate font-mono text-xs tabular-nums ${color}`}>
      {view.cacheText}
      {props.compact ? null : ` · ${view.contextText}`}
      {props.compact || view.contextNote === null ? null : ` · ${view.contextNote}`}
    </span>
  );
  if (props.compact)
    return (
      <span className="block min-w-0 truncate" aria-label={view.description}>
        {content}
      </span>
    );
  return (
    <HudTab>
      <span className="min-w-0 flex-auto truncate" aria-label={view.description}>
        {content}
      </span>
      <UsageWindows windows={usageWindows} poolLabel={props.quota?.poolLabel} />
    </HudTab>
  );
}

// Joins the composer's tab stack so tasks and notices share its outline and inset.
function HudTab({ children }: { children: ReactNode }) {
  return (
    <ComposerBanner.Attachment>
      <ComposerBanner.Root data-composer-cache-hud="true">
        <div className="flex min-h-7 min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-0.5 px-2.5 text-muted-foreground">
          {children}
        </div>
      </ComposerBanner.Root>
    </ComposerBanner.Attachment>
  );
}

function useCacheHudView(hud: OrchestrationV2CacheHud | null | undefined) {
  const expiry =
    hud?.ttlMs !== undefined &&
    ((hud.usage.cachedInputTokens ?? 0) > 0 || (hud.usage.cacheCreationTokens ?? 0) > 0)
      ? Date.parse(hud.usage.updatedAt) + hud.ttlMs
      : null;
  const clockSubscribe = (listener: () => void) =>
    expiry !== null ? subscribe(expiry, listener) : () => {};
  const snapshot = createCacheHudSnapshot(hud);
  return useSyncExternalStore(clockSubscribe, snapshot, snapshot);
}

function UsageWindows({
  windows,
  poolLabel,
}: {
  windows: readonly ServerProviderUsageWindow[];
  poolLabel: string | undefined;
}) {
  const gt = useGT();
  const messages = useMessages();
  const now = useNowAfter(Date.parse(useNowMinute()));
  if (windows.length === 0) return null;
  return (
    <span className="flex max-w-full flex-wrap items-center justify-end gap-x-3 gap-y-0.5 text-muted-foreground">
      {poolLabel ? <span className="font-medium text-foreground">{poolLabel}</span> : null}
      {windows.map((window) => {
        const label = usageWindowLabel(window);
        const remaining = Math.max(0, 100 - Math.round(window.usedPercent));
        const resetsIn = formatResetsIn(window, now, messages);
        return (
          <span
            key={window.id}
            className="whitespace-nowrap tabular-nums"
            aria-label={gt`${{ value1: window.label }}: ${{ remaining }}% left${{ value3: resetsIn ? `, ${resetsIn}` : "" }}`}
          >
            {label} {remaining}%{resetsIn ? ` ↻ ${resetsIn.replace(/^resets in /, "")}` : ""}
          </span>
        );
      })}
    </span>
  );
}

// "Session" -> "5h", "Weekly" -> "W", "Weekly · Fable" -> "F": the account-wide
// weekly and each model-scoped weekly get their own letter.
function usageWindowLabel(window: ServerProviderUsageWindow): string {
  if (window.kind === "session" && window.windowDurationMins === 300) return "5h";
  if (window.kind !== "weekly") return window.label;
  const scope = window.label.match(/^Weekly · (.+)$/)?.[1];
  return scope ? scope.charAt(0).toUpperCase() : "W";
}
