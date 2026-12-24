import { useGT, useMessages } from "gt-react-native";
import { useCallback, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { useIsFocused } from "@react-navigation/native";
import { AppState, View } from "react-native";
import type { OrchestrationV2CacheHud } from "@t3tools/contracts/orchestrationV2";
import {
  type cacheHudQuotaForModel,
  createCacheHudClock,
  createCacheHudSnapshot,
} from "@t3tools/shared/cacheHud";
import { formatResetsIn } from "@t3tools/shared/usageLimitsCopy";
import { formatModelSlugName } from "@t3tools/shared/model";
import { useNowMinuteMs } from "../../lib/clock";
import { AppText as Text } from "../../components/ui/AppText";

const subscribe = createCacheHudClock(
  () => AppState.currentState === "active",
  (refresh) => {
    const subscription = AppState.addEventListener("change", refresh);
    return () => subscription.remove();
  },
);

export function CacheHud(props: {
  hud: OrchestrationV2CacheHud | null | undefined;
  compact?: boolean;
  quota?: ReturnType<typeof cacheHudQuotaForModel>;
  modelLabel?: string;
  effortLabel?: string | null;
  contextControl?: ReactNode;
}) {
  const gt = useGT();
  const m = useMessages();
  const focused = useIsFocused();
  const now = useNowMinuteMs();
  const hud = props.hud;
  const expiry =
    hud?.ttlMs !== undefined &&
    ((hud.usage.cachedInputTokens ?? 0) > 0 || (hud.usage.cacheCreationTokens ?? 0) > 0)
      ? Date.parse(hud.usage.updatedAt) + hud.ttlMs
      : null;
  const clockSubscribe = useCallback(
    (listener: () => void) => (focused && expiry !== null ? subscribe(expiry, listener) : () => {}),
    [focused, expiry],
  );
  const snapshot = useMemo(() => createCacheHudSnapshot(hud), [hud]);
  const view = useSyncExternalStore(clockSubscribe, snapshot, snapshot);
  const usageWindows =
    props.quota?.windows.filter(
      (window) => window.kind === "session" || window.kind === "weekly",
    ) ?? [];
  if (!view && usageWindows.length === 0 && !props.modelLabel) return null;
  const color =
    view?.state === "expiring"
      ? "text-warning-foreground font-semibold"
      : view?.state === "cold" || view?.state === "unknown"
        ? "text-foreground-muted"
        : "text-foreground";
  const content = view ? (
    <Text
      className={`min-w-0 flex-1 font-mono text-xs ${color}`}
      numberOfLines={1}
      accessibilityLabel={view.description}
    >
      {view.cacheText}
    </Text>
  ) : (
    <View className="min-w-0 flex-1" />
  );
  const windows = (
    <View className="flex-row flex-wrap items-center gap-x-2 gap-y-0.5">
      {props.quota?.poolLabel ? (
        <Text className="text-xs font-t3-medium text-foreground">{props.quota.poolLabel}</Text>
      ) : null}
      {usageWindows.map((window) => {
        const label =
          window.kind === "weekly"
            ? gt({ context: "weekly usage window" })`Week`
            : window.windowDurationMins === 300
              ? "5h"
              : window.label;
        const reset = formatResetsIn(window, now, m, "refill");
        return (
          <Text
            key={window.id}
            className="font-mono text-[10px] text-foreground-muted"
            numberOfLines={1}
          >
            {label} {Math.max(0, 100 - Math.round(window.usedPercent))}%{reset ? ` ${reset}` : ""}
          </Text>
        );
      })}
    </View>
  );
  if (props.compact) {
    if (!view) return null;
    return (
      <Text
        className={`font-mono text-xs tabular-nums ${color}`}
        numberOfLines={1}
        accessibilityLabel={view.description}
      >
        {view.cacheText}
      </Text>
    );
  }
  const modelLabel = props.modelLabel ? formatModelSlugName(props.modelLabel) : null;
  return (
    <View className="gap-0.5 px-4 py-1.5">
      <View className="flex-row items-center gap-2">
        {content}
        {props.contextControl}
        {modelLabel ? (
          <View className="min-w-0 shrink items-end">
            <Text className="font-mono text-[10px] text-foreground-muted" numberOfLines={1}>
              {modelLabel}
            </Text>
            {props.effortLabel ? (
              <Text
                className="font-mono text-[10px] text-foreground-muted"
                numberOfLines={1}
                accessibilityLabel={gt`Model effort: ${{ value1: props.effortLabel }}`}
              >
                {props.effortLabel}
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>
      {usageWindows.length > 0 ? windows : null}
    </View>
  );
}
