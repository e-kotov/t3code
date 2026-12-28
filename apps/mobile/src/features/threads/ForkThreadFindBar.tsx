import { useIsFocused } from "@react-navigation/native";
import { useAtomValue } from "@effect/atom-react";
import { useGT, useMessages } from "gt-react-native";
import {
  use,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Keyboard, Pressable, Text, TextInput, View, type TextInputInstance } from "react-native";
import { AuthOrchestrationReadScope } from "@t3tools/contracts/auth";
import { MessageId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import {
  createForkThreadFindSession,
  forkThreadFindOpen,
} from "@t3tools/client-runtime/fork-mobile-thread-find";
import { executeAtomQuery } from "@t3tools/client-runtime/state/runtime";
import { requestThreadMessageJump } from "@t3tools/client-runtime/thread-message-jump";
import { noneSelectedLabel } from "@t3tools/client-runtime/work-log/user-input";
import { appAtomRegistry } from "../../state/atom-registry";
import { orchestrationEnvironment } from "../../state/orchestration";
import { serverEnvironment } from "../../state/server";
import { readEnvironmentScope, useEnvironmentScope } from "../../state/session";
import { useAppearancePreferences } from "../settings/appearance/AppearancePreferencesProvider";
import { useHardwareKeyboardCommand } from "../keyboard/hardwareKeyboardCommands";
import { NativeWorkspaceTabActivityContext } from "../../native/v5-workspace-context";

export function ForkThreadFindBar(props: {
  threadRef: ScopedThreadRef;
  enabled: boolean;
  top: number;
}) {
  const key = scopedThreadKey(props.threadRef);
  const focused = useIsFocused();
  const tabActive = use(NativeWorkspaceTabActivityContext)?.active ?? true;
  const canRead = useEnvironmentScope(props.threadRef.environmentId, AuthOrchestrationReadScope);
  const config = useAtomValue(serverEnvironment.configValueAtom(props.threadRef.environmentId));
  const { themeAppearance } = useAppearancePreferences();
  const enabled = props.enabled && focused && tabActive && canRead && config?.threadFind === true;
  const open = useSyncExternalStore(forkThreadFindOpen.subscribe, () =>
    forkThreadFindOpen.isOpen(key),
  );
  const inputRef = useRef<TextInputInstance>(null);
  const attachInput = useCallback((input: TextInputInstance | null) => {
    inputRef.current = input;
  }, []);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- release the thread's open-store entry on blur, permission loss, or unmount
  useLayoutEffect(() => {
    if (!enabled) return;
    return () => forkThreadFindOpen.close(key);
  }, [enabled, key]);
  useHardwareKeyboardCommand(enabled ? "focusSearch" : [], () => {
    if (!enabled) return false;
    forkThreadFindOpen.open(key);
    inputRef.current?.focus();
    return true;
  });
  return enabled && open ? (
    <FindBar
      key={`${key}:${themeAppearance}`}
      threadRef={props.threadRef}
      theme={themeAppearance}
      top={props.top}
      attachInput={attachInput}
    />
  ) : null;
}
function FindBar({
  threadRef,
  theme,
  top,
  attachInput,
}: {
  threadRef: ScopedThreadRef;
  theme: "dark" | "light";
  top: number;
  attachInput: (input: TextInputInstance | null) => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const { environmentId, threadId } = threadRef;
  const key = scopedThreadKey(threadRef);
  const [session] = useState(() => {
    const allowed = () =>
      forkThreadFindOpen.isOpen(key) &&
      readEnvironmentScope(environmentId, AuthOrchestrationReadScope) &&
      appAtomRegistry.get(serverEnvironment.configValueAtom(environmentId))?.threadFind === true;
    return createForkThreadFindSession({
      search: async (query, signal) => {
        if (!allowed()) return null;
        const atom = orchestrationEnvironment.threadFind({
          environmentId,
          input: {
            threadId,
            ...query,
            theme: theme,
            noneSelectedLabel: noneSelectedLabel(m),
          },
        });
        const result = await executeAtomQuery(appAtomRegistry, atom, {
          signal,
          reportFailure: false,
          refresh: true,
        });
        return result._tag === "Success" && allowed() ? result.value : null;
      },
      jump: (entryId) =>
        allowed() ? requestThreadMessageJump(key, MessageId.make(entryId)) : undefined,
    });
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- cancel in-flight search and the owned jump when the bar unmounts
  useEffect(() => () => session.clear(), [session]);
  const state = useSyncExternalStore(session.subscribe, session.read);
  const total = state.result?.totalMatches ?? 0;
  const count = state.loading
    ? gt`Searching…`
    : state.error
      ? gt`Search failed`
      : state.draft.trim()
        ? `${total ? (state.result?.activeIndex ?? 0) + 1 : 0}/${total}`
        : "";
  const disabled = state.loading || total === 0;
  const close = () => {
    session.clear();
    Keyboard.dismiss();
    forkThreadFindOpen.close(key);
  };
  return (
    <View
      className="absolute left-3 right-3 z-30 rounded-xl border border-border bg-screen p-2"
      style={{ top: top }}
    >
      <View className="flex-row items-center gap-2">
        <TextInput
          autoFocus
          ref={attachInput}
          value={state.draft}
          onChangeText={session.setQuery}
          placeholder={gt`Find in thread`}
          accessibilityLabel={gt`Find in thread`}
          autoCorrect={false}
          autoCapitalize="none"
          maxLength={200}
          returnKeyType="search"
          onSubmitEditing={() => (state.error ? session.setQuery(state.draft) : session.step(1))}
          className="min-h-11 flex-1 text-foreground"
        />
        {state.draft.length > 0 ? (
          <Pressable
            onPress={() => session.setQuery("")}
            accessibilityRole="button"
            accessibilityLabel={gt`Clear search`}
            className="h-11 w-11 items-center justify-center"
          >
            <Text className="text-foreground">×</Text>
          </Pressable>
        ) : null}
        <Pressable
          onPress={close}
          accessibilityRole="button"
          accessibilityLabel={gt`Close search`}
          className="h-11 items-center justify-center px-2"
        >
          <Text className="text-foreground">{gt`Close`}</Text>
        </Pressable>
      </View>
      <View className="flex-row items-center gap-2">
        <Text accessibilityLiveRegion="polite" className="flex-1 text-foreground">
          {count}
        </Text>
        {state.error ? (
          <Pressable
            onPress={() => session.setQuery(state.draft)}
            accessibilityRole="button"
            className="h-11 items-center justify-center px-2"
          >
            <Text className="text-foreground">{gt`Retry`}</Text>
          </Pressable>
        ) : null}
        <Pressable
          disabled={disabled}
          onPress={() => session.step(-1)}
          accessibilityRole="button"
          accessibilityLabel={gt`Previous match`}
          accessibilityState={{ disabled }}
          className="h-11 w-11 items-center justify-center"
        >
          <Text className={disabled ? "text-foreground-muted" : "text-foreground"}>↑</Text>
        </Pressable>
        <Pressable
          disabled={disabled}
          onPress={() => session.step(1)}
          accessibilityRole="button"
          accessibilityLabel={gt`Next match`}
          accessibilityState={{ disabled }}
          className="h-11 w-11 items-center justify-center"
        >
          <Text className={disabled ? "text-foreground-muted" : "text-foreground"}>↓</Text>
        </Pressable>
      </View>
    </View>
  );
}
