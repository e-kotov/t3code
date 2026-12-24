import type { AssistantCitation } from "@t3tools/contracts/assistantCitations";
import { requireNativeView, requireOptionalNativeModule } from "expo";
import {
  createContext,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type ComponentType,
  type ReactNode,
} from "react";
import { Platform, type NativeSyntheticEvent, type ViewProps } from "react-native";
import Animated from "react-native-reanimated";
import type { AssistantCitationPassageLocation } from "../../lib/assistantCitationPassage";

export interface AssistantCitationPassageTarget {
  readonly requestId: number;
  readonly rowId: string;
  readonly citation: AssistantCitation;
  readonly topInset: number;
}

function resolveNativePassage() {
  if (Platform.OS !== "android") return null;
  try {
    if (!requireOptionalNativeModule("T3CitationPassage")) return null;
    return requireNativeView<
      ViewProps & {
        readonly targetJson: string;
        readonly onLocated: (event: NativeSyntheticEvent<AssistantCitationPassageLocation>) => void;
      }
    >("T3CitationPassage");
  } catch {
    return null;
  }
}

const NativePassage = resolveNativePassage();

export const MobileTablePassageTarget = createContext<{
  readonly target: AssistantCitationPassageTarget;
  readonly claim: (id: number) => () => void;
  readonly locate: (id: number, windowTop: number) => void;
  readonly unavailable: (id: number) => boolean;
} | null>(null);

export function AssistantCitationPassage({
  rowId,
  target: requested,
  onLocated,
  measureViewportTop,
  children,
  ...props
}: Omit<ComponentProps<typeof Animated.View>, "children"> & {
  readonly children?: ReactNode;
  readonly rowId: string;
  readonly target: AssistantCitationPassageTarget | null;
  readonly onLocated: (location: AssistantCitationPassageLocation) => void;
  readonly measureViewportTop?: ((report: (top: number) => void) => void) | undefined;
}) {
  const target = requested?.rowId === rowId ? requested : null;
  const tableRequest = useRef<number | null>(null);
  const [tableOwner, setTableOwner] = useState<number | null>(null);
  const [preparedRequest, setPreparedRequest] = useState<number | null>(null);
  const targetId = target?.requestId ?? null;
  const claim = useCallback((id: number) => {
    tableRequest.current = id;
    setTableOwner(id);
    return () => {
      if (tableRequest.current !== id) return;
      tableRequest.current = null;
      setTableOwner((owner) => (owner === id ? null : owner));
    };
  }, []);
  // Child layout effects claim an exact table target before Android's native view can paint.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync, react/set-state-in-effect -- Start the native highlighter only after its descendants register ownership.
  useLayoutEffect(() => setPreparedRequest(targetId), [targetId]);
  const tableTarget = target
    ? {
        target,
        claim,
        unavailable: (id: number) => {
          if (tableRequest.current !== id || target.requestId !== id) return false;
          // Don't let the message-level native fallback claim it highlighted a precise table range.
          onLocated({ requestId: id, found: false });
          return true;
        },
        locate: (id: number, windowTop: number) => {
          const report = (viewportTop: number) => {
            if (tableRequest.current === id && target.requestId === id) {
              onLocated({
                requestId: id,
                found: true,
                delta: windowTop - viewportTop - target.topInset,
              });
            }
          };
          if (measureViewportTop) measureViewportTop(report);
          else report(0);
        },
      }
    : null;
  return (
    <Animated.View {...props} collapsable={false}>
      <MobileTablePassageTarget value={tableTarget}>{children}</MobileTablePassageTarget>
      {NativePassage && target && preparedRequest === targetId && tableOwner !== targetId ? (
        <NativePassage
          pointerEvents="none"
          style={{ position: "absolute", width: 0, height: 0 }}
          targetJson={JSON.stringify({
            ...target.citation,
            requestId: target.requestId,
            topInset: target.topInset,
          })}
          onLocated={({ nativeEvent }) => {
            if (nativeEvent.requestId !== tableRequest.current) onLocated(nativeEvent);
          }}
        />
      ) : null}
    </Animated.View>
  );
}

/** Compose outside the disclosure row so native passage coordinates keep the same ancestry. */
export function withAssistantCitationPassage<P extends object>(Row: ComponentType<P>) {
  return function CitationRow({
    citationPassage,
    ...props
  }: P & {
    readonly citationPassage: Omit<ComponentProps<typeof AssistantCitationPassage>, "children">;
  }) {
    return (
      <AssistantCitationPassage {...citationPassage}>
        <Row {...(props as P)} />
      </AssistantCitationPassage>
    );
  };
}
