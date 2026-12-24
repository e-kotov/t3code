import type { OrchestrationV2CacheHud } from "@t3tools/contracts/orchestrationV2";
import { createCacheHudClock, createCacheHudSnapshot } from "@t3tools/shared/cacheHud";
import { useCallback, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { Text } from "nitro-ui-renderer";

import { currentAppState, onAppStateChange } from "../../platform/deviceSignals.ts";
import { type Theme, useTheme } from "../../ui/theme.ts";

const METADATA_LINE_HEIGHT = 17;
const FADE_STYLE = { opacity: 0.55 } as const;
const FLEX_SHRINK_LAYOUT = { flexShrink: 1 } as const;
const FOLLOW_ENV_LAYOUT = { flexShrink: 1, marginLeft: 4 } as const;

const subscribeHudClock = createCacheHudClock(
  () => currentAppState() !== "background",
  (refresh) => onAppStateChange(() => refresh()),
);

function cacheHudExpiryMs(hud: OrchestrationV2CacheHud): number | null {
  if (
    hud.ttlMs === undefined ||
    ((hud.usage.cachedInputTokens ?? 0) <= 0 && (hud.usage.cacheCreationTokens ?? 0) <= 0)
  ) {
    return null;
  }
  const updatedMs = Date.parse(hud.usage.updatedAt);
  return Number.isFinite(updatedMs) ? updatedMs + hud.ttlMs : null;
}

function cacheColor(theme: Theme, state: string): string {
  if (state === "expiring") return theme.warningForeground;
  if (state === "cold" || state === "unknown") return theme.tertiary;
  return theme.foreground;
}

export function ForkThreadRowCacheItem(props: {
  readonly hud: OrchestrationV2CacheHud;
  readonly fade?: boolean | undefined;
  readonly followEnvironment?: boolean | undefined;
}) {
  const theme = useTheme();
  const expiry = cacheHudExpiryMs(props.hud);
  const subscribe = useCallback(
    (listener: () => void) => (expiry === null ? () => {} : subscribeHudClock(expiry, listener)),
    [expiry],
  );
  const snapshot = useMemo(() => createCacheHudSnapshot(props.hud), [props.hud]);
  const view = useSyncExternalStore(subscribe, snapshot, snapshot);
  if (!view) return null;
  return (
    <Text
      fontSize={12}
      lineHeight={METADATA_LINE_HEIGHT}
      fontWeight={view.state === "expiring" ? "semibold" : "regular"}
      color={cacheColor(theme, view.state)}
      numberOfLines={1}
      iosRenderer="core-text"
      ellipsizeMode="tail"
      layout={props.followEnvironment ? FOLLOW_ENV_LAYOUT : FLEX_SHRINK_LAYOUT}
      style={props.fade ? FADE_STYLE : undefined}
    >
      {view.cacheText}
    </Text>
  );
}

export type ThreadRowCacheHud = OrchestrationV2CacheHud | null | undefined;

export function renderThreadRowCacheNode(
  hud: ThreadRowCacheHud,
  fade?: boolean,
  followEnvironment?: boolean,
): ReactNode {
  if (!hud) return null;
  return <ForkThreadRowCacheItem hud={hud} fade={fade} followEnvironment={followEnvironment} />;
}
