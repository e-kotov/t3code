export type ForkHistorySwipePhase =
  | { readonly kind: "begin" | "cancel"; readonly at: number }
  | {
      readonly kind: "end";
      readonly at: number;
      readonly deltaX: number;
      readonly travelX: number;
      readonly travelY: number;
    };

export interface ForkHistorySwipeBridge {
  readonly isAvailable: () => Promise<boolean>;
  readonly subscribe: (listener: (phase: ForkHistorySwipePhase) => void) => () => void;
}
