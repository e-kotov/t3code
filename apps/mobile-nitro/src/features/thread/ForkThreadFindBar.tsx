import { useAtomValue } from "@effect/atom-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Text, TextInput, type TextInputRef, View } from "nitro-ui-renderer";
import { msg } from "gt-i18n";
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
import { useMessages } from "../../i18n/messages.ts";
import { useIsFocused } from "../../lib/screenState.ts";
import { appAtomRegistry } from "../../state/registry.ts";
import { orchestrationEnvironment } from "../../state/orchestration.ts";
import {
  readEnvironmentScope,
  serverEnvironment,
  useEnvironmentScope,
} from "../../state/server.ts";
import { Pressable } from "../../ui/Pressable.tsx";
import { useTheme } from "../../ui/theme.ts";
import { dismissKeyboard } from "../../ui/uikit.ts";
import { useHardwareKeyboardCommand } from "../keyboard/hardwareKeyboardCommands.ts";

export function ForkThreadFindBar(props: { threadRef: ScopedThreadRef; enabled: boolean }) {
  const key = scopedThreadKey(props.threadRef);
  const focused = useIsFocused();
  const canRead = useEnvironmentScope(props.threadRef.environmentId, AuthOrchestrationReadScope);
  const config = useAtomValue(serverEnvironment.configValueAtom(props.threadRef.environmentId));
  const theme = useTheme();
  const enabled = props.enabled && focused && canRead && config?.threadFind === true;
  const open = useSyncExternalStore(forkThreadFindOpen.subscribe, () =>
    forkThreadFindOpen.isOpen(key),
  );
  const inputRef = useRef<TextInputRef | null>(null);
  const attachInput = useCallback((input: TextInputRef | null) => {
    inputRef.current = input;
    input?.focus();
  }, []);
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
      key={`${key}:${theme.appearance}`}
      threadRef={props.threadRef}
      attachInput={attachInput}
    />
  ) : null;
}
function FindBar({
  threadRef,
  attachInput,
}: {
  threadRef: ScopedThreadRef;
  attachInput: (input: TextInputRef | null) => void;
}) {
  const m = useMessages();
  const theme = useTheme();
  const { environmentId, threadId } = threadRef;
  const key = scopedThreadKey(threadRef);
  const [resetKey, setResetKey] = useState(0);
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
            theme: theme.appearance,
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
  useEffect(() => () => session.clear(), [session]);
  const state = useSyncExternalStore(session.subscribe, session.read);
  const total = state.result?.totalMatches ?? 0;
  const count = state.loading
    ? m(msg("Searching…"))
    : state.error
      ? m(msg("Search failed"))
      : state.draft.trim()
        ? `${total ? (state.result?.activeIndex ?? 0) + 1 : 0}/${total}`
        : "";
  const disabled = state.loading || total === 0;
  const close = () => {
    session.clear();
    dismissKeyboard();
    forkThreadFindOpen.close(key);
  };
  const control = (label: string, text: string, onPress: () => void, blocked = false) => (
    <Pressable
      onPress={onPress}
      disabled={blocked}
      accessibilityTitle={label}
      layout={{
        minWidth: 44,
        height: 40,
        alignItems: "center",
        justifyContent: "center",
        paddingLeft: 6,
        paddingRight: 6,
      }}
    >
      <Text fontSize={16} color={blocked ? theme.muted : theme.foreground}>
        {text}
      </Text>
    </Pressable>
  );
  return (
    <View layout={{ padding: 8, gap: 4 }} style={{ background: theme.screen }}>
      <View layout={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        <TextInput
          key={resetKey}
          defaultValue=""
          ref={attachInput}
          placeholder={m(msg("Find in thread"))}
          onBeforeTextChange={(edit) =>
            edit.proposedText.length <= 200 ? edit.proposedText : edit.text
          }
          onTextChanged={(change) => session.setQuery(change.text)}
          layout={{ flex: 1, height: 44, paddingLeft: 10, paddingRight: 10, borderWidth: 1 }}
          style={{
            background: theme.inputBackground,
            cornerRadius: 12,
            borderColor: theme.inputBorder,
          }}
        />
        {state.draft.length
          ? control(m(msg("Clear search")), "×", () => {
              session.setQuery("");
              setResetKey((x) => x + 1);
            })
          : null}
        {control(m(msg("Close search")), m(msg("Close")), close)}
      </View>
      <View layout={{ flexDirection: "row", alignItems: "center" }}>
        <Text layout={{ flex: 1 }} fontSize={13} color={theme.foreground}>
          {count}
        </Text>
        {state.error
          ? control(m(msg("Retry")), m(msg("Retry")), () => session.setQuery(state.draft))
          : null}
        {control(m(msg("Previous match")), "↑", () => session.step(-1), disabled)}
        {control(m(msg("Next match")), "↓", () => session.step(1), disabled)}
      </View>
    </View>
  );
}
