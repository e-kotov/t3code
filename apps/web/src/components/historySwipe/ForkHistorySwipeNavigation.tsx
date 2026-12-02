import type { DesktopBridge } from "@t3tools/contracts";
import { ArrowLeftIcon, ArrowRightIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { HistorySwipeNavigation } from "../HistorySwipeNavigation";
import { bindNativeHistorySwipe } from "./bindNativeHistorySwipe";
import "./forkHistorySwipe.css";

type Bridge = NonNullable<DesktopBridge["forkHistorySwipe"]>;
type Feedback = Parameters<typeof bindNativeHistorySwipe>[1];
type Frame = Parameters<Feedback["update"]>;

function createSwipeFeedback(indicator: HTMLDivElement) {
  let frame: Frame | undefined;
  let pendingPaint: number | undefined;
  let previousBounds: Frame[2] | undefined;

  function paint() {
    pendingPaint = undefined;
    if (!frame) return;
    const [direction, progress, bounds] = frame;
    frame = undefined;
    if (bounds !== previousBounds) {
      indicator.style.left = `${bounds.left}px`;
      indicator.style.top = `${bounds.top}px`;
      indicator.style.width = `${bounds.width}px`;
      indicator.style.height = `${bounds.height}px`;
      previousBounds = bounds;
    }
    indicator.dataset.direction = direction;
    indicator.dataset.phase = "tracking";
    indicator.dataset.ready = String(progress >= 1);
    indicator.style.setProperty("--swipe-progress", String(progress));
  }

  function stopPaint() {
    if (pendingPaint !== undefined) window.cancelAnimationFrame(pendingPaint);
    pendingPaint = undefined;
  }

  return {
    update(...next: Frame) {
      frame = next;
      pendingPaint ??= window.requestAnimationFrame(paint);
    },
    finish(committed: boolean) {
      stopPaint();
      if (committed) paint();
      frame = undefined;
      // A sub-frame cancellation should stay invisible.
      if (indicator.dataset.phase === "tracking") {
        indicator.dataset.phase = committed ? "committed" : "cancelled";
      }
    },
    dispose: stopPaint,
  };
}

function NativeHistorySwipeIndicator({ bridge }: { bridge: Bridge }) {
  const ref = useRef<HTMLDivElement>(null);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Subscribe to window and native input for this overlay's lifetime.
  useEffect(() => {
    if (!ref.current) return;
    const feedback = createSwipeFeedback(ref.current);
    const unbind = bindNativeHistorySwipe(bridge, feedback);
    return () => {
      unbind();
      feedback.dispose();
    };
  }, [bridge]);

  return (
    <div ref={ref} aria-hidden="true" className="fork-history-swipe" data-slot="history-swipe">
      <div className="fork-history-swipe-indicator">
        <ArrowLeftIcon className="fork-history-swipe-back size-5" />
        <ArrowRightIcon className="fork-history-swipe-forward size-5" />
      </div>
    </div>
  );
}

export function ForkHistorySwipeNavigation() {
  const bridge = window.desktopBridge?.forkHistorySwipe;
  const [available, setAvailable] = useState(false);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- The desktop shell owns native monitor availability.
  useEffect(() => {
    if (!bridge) return;
    let mounted = true;
    void bridge.isAvailable().then(
      (ready) => {
        if (mounted) setAvailable(ready);
      },
      () => undefined,
    );
    return () => {
      mounted = false;
    };
  }, [bridge]);

  return bridge && available ? (
    <NativeHistorySwipeIndicator bridge={bridge} />
  ) : (
    <HistorySwipeNavigation />
  );
}
