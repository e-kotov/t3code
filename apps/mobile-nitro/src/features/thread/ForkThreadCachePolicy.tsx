import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { runAtomCommand } from "@t3tools/client-runtime/state/runtime";
import { AuthSettingsWriteScope } from "@t3tools/contracts/auth";
import { supportsNeonCacheWarming } from "@t3tools/shared/cacheHud";
import {
  cachePolicyChoices,
  cachePolicyDriver,
  supportsThreadCachePolicy,
  threadCachePolicy,
  threadCacheMenuMode,
  visibleThreadCachePolicy,
} from "@t3tools/shared/threadCachePolicy";
import { msg } from "gt-i18n";
import { View } from "nitro-ui-renderer";

import { useMessages } from "../../i18n/messages.ts";
import { appAtomRegistry } from "../../state/registry.ts";
import { serverEnvironment, useEnvironmentScope } from "../../state/server.ts";
import { Icon } from "../../ui/Icon.tsx";
import { MenuOverlay } from "../../ui/MenuButton.tsx";
import { useTheme } from "../../ui/theme.ts";

export type CacheThread = Pick<
  EnvironmentThreadShell,
  "environmentId" | "id" | "cacheHud" | "modelSelection"
>;

/** apps/mobile's per-thread idle cache policy, or null where the machine or model has none. */
export function useThreadCachePolicy(thread: CacheThread) {
  const { instanceId, model } = thread.modelSelection;
  const fallbackDriver = thread.cacheHud?.driver;
  const canWrite = useEnvironmentScope(thread.environmentId, AuthSettingsWriteScope);
  // A string, so provider status pushes that leave the policy alone do not redraw every row.
  const key = useAtomValue(serverEnvironment.configValueAtom(thread.environmentId), (config) => {
    if (config?.settings === undefined) return "";
    const { settings } = config;
    const mode = threadCacheMenuMode(settings, config.environment.capabilities);
    if (mode === "hidden") return "";
    const machine = mode === "machine";
    const driver = cachePolicyDriver(settings, instanceId, fallbackDriver);
    if (!supportsThreadCachePolicy(driver, model, supportsNeonCacheWarming(config), machine))
      return "";
    return `${visibleThreadCachePolicy(threadCachePolicy(settings, thread.id), machine)}\t${driver ?? ""}\t${mode}`;
  });
  if (key === "") return null;
  const [policyKey, driver, mode] = key.split("\t");
  const choices = cachePolicyChoices(driver, mode === "machine");
  const policy = choices.find((choice) => choice.value === policyKey)?.value ?? "default";
  return { policy, choices, canWrite };
}

export function ThreadCachePolicyChip(props: {
  readonly thread: CacheThread;
  readonly menu: NonNullable<ReturnType<typeof useThreadCachePolicy>>;
}) {
  const { thread, menu } = props;
  const theme = useTheme();
  const m = useMessages();
  const group = m(msg("Idle cache policy"));
  return (
    <View
      layout={{ width: 28, height: 22, alignItems: "center", justifyContent: "center" }}
      style={{ opacity: menu.policy === "off" ? 0.5 : 1 }}
    >
      <Icon
        name="cpu"
        size={15}
        color={menu.policy === "warm" ? theme.warningForeground : theme.iconMuted}
      />
      <MenuOverlay
        accessibilityTitle={group}
        items={menu.choices.map((choice) => ({
          id: choice.value,
          title: choice.label,
          subtitle: choice.description,
          group,
          on: choice.value === menu.policy,
          disabled: !menu.canWrite,
        }))}
        onSelect={(id) => {
          const choice = menu.choices.find((entry) => entry.value === id);
          if (choice === undefined || !menu.canWrite) return;
          void runAtomCommand(appAtomRegistry, serverEnvironment.updateSettings, {
            environmentId: thread.environmentId,
            input: { patch: { threadCachePolicies: { [thread.id]: choice.value } } },
          });
        }}
      />
    </View>
  );
}

export function ForkThreadCachePolicy({ thread }: { readonly thread: CacheThread }) {
  const menu = useThreadCachePolicy(thread);
  return menu === null ? null : <ThreadCachePolicyChip thread={thread} menu={menu} />;
}
