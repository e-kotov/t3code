import type { AssistantCitation } from "@t3tools/contracts";
import { requireNativeView, requireOptionalNativeModule } from "expo";
import {
  createContext,
  useRef,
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
  const tableTarget = target
    ? {
        target,
        claim: (id: number) => {
          tableRequest.current = id;
          return () => {
            if (tableRequest.current === id) tableRequest.current = null;
          };
        },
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
      {NativePassage && target ? (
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
