import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { formatModelSelectionEffort } from "@t3tools/client-runtime/state/thread-execution";
import {
  AuthOrchestrationOperateScope,
  type OrchestrationV2CacheHud,
  type ScopedThreadRef,
} from "@t3tools/contracts";
import {
  cacheHudQuotaForModel,
  createCacheHudClock,
  createCacheHudSnapshot,
  focusedCacheHud,
  presentCacheHud,
} from "@t3tools/shared/cacheHud";
import { formatModelSlugName } from "@t3tools/shared/model";
import { msg } from "gt-i18n";
import { useCallback, useMemo, useSyncExternalStore } from "react";
import { Text, View } from "nitro-ui-renderer";

import { useMessages } from "../../i18n/messages.ts";
import { currentAppState, onAppStateChange } from "../../platform/deviceSignals.ts";
import { appAtomRegistry } from "../../state/registry.ts";
import {
  readEnvironmentScope,
  serverEnvironment,
  useEnvironmentScope,
} from "../../state/server.ts";
import { environmentThreadDetails, sendMessage } from "../../state/threads.ts";
import { MenuOverlay } from "../../ui/MenuButton.tsx";
import { type Theme, useTheme } from "../../ui/theme.ts";
import { alert } from "../../ui/uikit.ts";
import { useNowMinuteMs } from "../usage/UsageLimits.tsx";
import {
  cacheHudExpiryMs,
  cacheHudUsageWindowTexts,
  contextUsageSummary,
} from "./forkCacheHudText.ts";

import { ThreadCachePolicyChip, useThreadCachePolicy } from "./ForkThreadCachePolicy.tsx";

const subscribeHudClock = createCacheHudClock(
  () => currentAppState() !== "background",
  (refresh) => onAppStateChange(() => refresh()),
);

/** The HUD's phase (hot, expiring, cold), redrawn only when the cache crosses a boundary. */
export function useCacheHudView(hud: OrchestrationV2CacheHud | null | undefined) {
  const expiry = cacheHudExpiryMs(hud);
  const subscribe = useCallback(
    (listener: () => void) => (expiry === null ? () => {} : subscribeHudClock(expiry, listener)),
    [expiry],
  );
  const snapshot = useMemo(() => createCacheHudSnapshot(hud), [hud]);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

export function cacheHudColor(
  theme: Theme,
  state: ReturnType<typeof presentCacheHud>["state"],
): string {
  return state === "expiring"
    ? theme.warningForeground
    : state === "cold" || state === "unknown"
      ? theme.muted
      : theme.foreground;
}

function ContextControl(props: {
  readonly hud: OrchestrationV2CacheHud;
  readonly thread: EnvironmentThreadShell;
  readonly readOnly: boolean;
}) {
  const { hud, thread } = props;
  const theme = useTheme();
  const m = useMessages();
  const hasScope = useEnvironmentScope(thread.environmentId, AuthOrchestrationOperateScope);
  const canOperate = hasScope && !props.readOnly;
  const view = presentCacheHud(hud, 0);
  const compact = () => {
    if (!canOperate || !readEnvironmentScope(thread.environmentId, AuthOrchestrationOperateScope))
      return;
    void sendMessage({
      environmentId: thread.environmentId,
      threadId: thread.id,
      text: "/compact",
      followUp: "queue",
      // The thread's own model, so a model picked in the composer stays for the next send.
      modelSelection: thread.modelSelection,
    }).then((result) => {
      if (result?._tag === "Failure") {
        alert(m(msg("Could not queue compaction")), m(msg("Please try again.")));
      }
    });
  };
  return (
    <View
      layout={{
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        minHeight: 28,
        paddingLeft: 8,
        paddingRight: 8,
        borderWidth: 1,
      }}
      style={{ borderColor: theme.border, cornerRadius: 14 }}
    >
      <Text fontSize={12} color={theme.foreground} numberOfLines={1}>
        {view.contextPercentage === null
          ? view.contextText
          : `${view.contextText} · ${view.contextPercentage}%`}
      </Text>
      <MenuOverlay
        accessibilityTitle={m(msg("Context window"))}
        items={[
          {
            id: "usage",
            title: contextUsageSummary(hud),
            group: "",
            on: false,
            disabled: true,
          },
          {
            id: "compact",
            title: m(msg("Compact now")),
            subtitle: m(msg("Summarize this conversation to free context")),
            group: "",
            on: false,
            disabled: !canOperate,
          },
        ]}
        onSelect={(id) => {
          if (id === "compact") compact();
        }}
      />
    </View>
  );
}

/**
 * apps/mobile's thread header HUD: cache expiry and hit rate, the context meter with Compact,
 * the model and effort, and the 5-hour and weekly quota left for that model. Shown above the
 * composer, since the Nitro navigation bar has no room for a second line.
 */
export function ForkThreadCacheHud(props: {
  readonly thread: EnvironmentThreadShell;
  readonly threadRef: ScopedThreadRef;
  readonly readOnly?: boolean;
}) {
  const { thread, threadRef } = props;
  const theme = useTheme();
  const m = useMessages();
  const now = useNowMinuteMs();
  const detailAtom = environmentThreadDetails.threadAtom(threadRef);
  // A string, so streamed updates that leave the HUD unchanged do not redraw it.
  const signature = useAtomValue(detailAtom, (detail) =>
    JSON.stringify(focusedCacheHud(thread.cacheHud, detail?.projection)),
  );
  const hud = useMemo(
    () => focusedCacheHud(thread.cacheHud, appAtomRegistry.get(detailAtom)?.projection),
    [signature, thread.cacheHud, detailAtom],
  );
  const config = useAtomValue(serverEnvironment.configValueAtom(thread.environmentId));
  const view = useCacheHudView(hud);
  const selection = thread.modelSelection;
  const provider = config?.providers.find((entry) => entry.instanceId === selection.instanceId);
  const quota = cacheHudQuotaForModel(provider, selection.model);
  const windows = cacheHudUsageWindowTexts(quota?.windows, now, m);
  const effort = formatModelSelectionEffort(selection, provider?.models);
  const policy = useThreadCachePolicy(thread);
  const showPolicy = policy !== null && props.readOnly !== true;
  if (hud === null && windows.length === 0 && !showPolicy) return null;
  const model = [formatModelSlugName(selection.model), effort].filter(Boolean).join(" · ");
  return (
    <View layout={{ gap: 2, paddingLeft: 16, paddingRight: 16 }}>
      <View layout={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text
          fontSize={12}
          fontWeight={view?.state === "expiring" ? "semibold" : "regular"}
          color={view === null ? theme.muted : cacheHudColor(theme, view.state)}
          numberOfLines={1}
          layout={{ flex: 1 }}
        >
          {view?.cacheText ?? ""}
        </Text>
        {hud === null ? null : (
          <ContextControl hud={hud} thread={thread} readOnly={props.readOnly === true} />
        )}
        {showPolicy ? <ThreadCachePolicyChip thread={thread} menu={policy} /> : null}
        <Text fontSize={11} color={theme.muted} numberOfLines={1} layout={{ flexShrink: 1 }}>
          {model}
        </Text>
      </View>
      {windows.length === 0 ? null : (
        <Text fontSize={11} color={theme.muted} numberOfLines={1}>
          {[quota?.poolLabel, ...windows.map((window) => window.text)].filter(Boolean).join("  ")}
        </Text>
      )}
    </View>
  );
}
