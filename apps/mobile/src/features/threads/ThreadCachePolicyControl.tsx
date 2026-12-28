import { useGT } from "gt-react-native";
import { useId } from "react";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { MenuAction } from "@react-native-menu/menu";
import { useAtomValue } from "@effect/atom-react";
import { AuthSettingsWriteScope } from "@t3tools/contracts/auth";
import {
  CACHE_CHIP_PATH,
  CACHE_CHIP_CLIPS,
  CACHE_CHIP_MODIFIERS,
  cachePolicyChoices,
  cachePolicyDriver,
  supportsThreadCachePolicy,
  threadCachePolicy,
  threadCacheMenuMode,
  visibleThreadCachePolicy,
} from "@t3tools/shared/threadCachePolicy";
import { supportsNeonCacheWarming } from "@t3tools/shared/cacheHud";
import { Pressable } from "react-native";
import Svg, { Path, Defs, ClipPath } from "react-native-svg";
import { ThreadCachePolicyMenu as Menu } from "./ThreadCachePolicyMenu";
import { useEnvironmentScope } from "../../state/session";
import { serverEnvironment } from "../../state/server";
import { useAtomCommand } from "../../state/use-atom-command";
import { useAppearancePreferences } from "../settings/appearance/AppearancePreferencesProvider";

type CacheThread = Pick<
  EnvironmentThreadShell,
  "environmentId" | "id" | "cacheHud" | "modelSelection"
>;

export function useThreadCachePolicyMenu(thread: CacheThread) {
  const serverConfig = useAtomValue(serverEnvironment.configValueAtom(thread.environmentId));
  const settings = useAtomValue(serverEnvironment.settingsValueAtom(thread.environmentId));
  const canWrite = useEnvironmentScope(thread.environmentId, AuthSettingsWriteScope);
  const update = useAtomCommand(serverEnvironment.updateSettings, {
    label: "thread idle cache policy",
  });
  const mode = threadCacheMenuMode(settings, serverConfig?.environment.capabilities);
  const machine = mode === "machine";
  const policy = settings
    ? visibleThreadCachePolicy(threadCachePolicy(settings, thread.id), machine)
    : "default";
  const driver = settings
    ? cachePolicyDriver(settings, thread.modelSelection.instanceId, thread.cacheHud?.driver)
    : thread.cacheHud?.driver;
  const supported =
    mode !== "hidden" &&
    supportsThreadCachePolicy(
      driver,
      thread.modelSelection.model,
      supportsNeonCacheWarming(serverConfig),
      machine,
    );
  const choices = cachePolicyChoices(driver, machine);
  const actions: MenuAction[] = supported
    ? choices.map((choice) => ({
        id: `cache-policy:${choice.value}`,
        title: choice.label,
        subtitle: choice.description,
        state: policy === choice.value ? "on" : "off",
        attributes: { disabled: !canWrite },
      }))
    : [];
  const handleAction = (event: string) => {
    const choice = choices.find((entry) => event === `cache-policy:${entry.value}`);
    if (!supported || !choice) return false;
    if (canWrite)
      void update({
        environmentId: thread.environmentId,
        input: { patch: { threadCachePolicies: { [thread.id]: choice.value } } },
      });
    return true;
  };
  return { policy, driver, actions, handleAction, supported, canWrite, machine };
}

export function ThreadCachePolicyControl({
  thread,
  compact = false,
}: {
  readonly thread: CacheThread;
  readonly compact?: boolean | undefined;
}) {
  const gt = useGT();
  const menu = useThreadCachePolicyMenu(thread);
  const { themeVariables: colors } = useAppearancePreferences();
  const maskId = useId();
  if (!menu.supported) return null;
  const color =
    menu.policy === "warm"
      ? colors["--color-warning-foreground"]
      : colors["--color-foreground-muted"];
  const label =
    cachePolicyChoices(menu.driver, menu.machine).find((choice) => choice.value === menu.policy)
      ?.label ?? "Compact before expiry";
  return (
    <Menu
      key={`${thread.environmentId}:${thread.id}`}
      title={gt`Idle cache policy`}
      actions={menu.actions}
      onPressAction={({ nativeEvent }) => {
        menu.handleAction(nativeEvent.event);
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={gt`Idle cache policy: ${{ value1: label }}`}
        accessibilityHint={
          menu.machine
            ? undefined
            : gt`Choose Default, Keep warm, Compact before expiry (Claude), or Off.`
        }
        disabled={!menu.canWrite}
        onTouchStart={(event) => event.stopPropagation()}
        className={
          compact
            ? "-m-2.5 items-center justify-center p-2.5"
            : "ml-1 h-11 w-11 items-center justify-center"
        }
        accessibilityState={{ disabled: !menu.canWrite }}
      >
        <Svg
          width={compact ? 15 : 18}
          height={compact ? 15 : 18}
          viewBox="0 0 24 24"
          fill="none"
          stroke={color}
          strokeWidth={1.6}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <Defs>
            <ClipPath id={maskId}>
              <Path
                d={CACHE_CHIP_CLIPS[menu.policy]}
                clipRule="evenodd"
                fillRule="evenodd"
                fill={color}
              />
            </ClipPath>
          </Defs>
          <Path d={CACHE_CHIP_PATH} clipPath={`url(#${maskId})`} />
          <Path d={CACHE_CHIP_MODIFIERS[menu.policy]} />
        </Svg>
      </Pressable>
    </Menu>
  );
}
