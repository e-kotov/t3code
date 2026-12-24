import type { DesktopBridge } from "@t3tools/contracts/ipc";

import {
  canNavigateHistory,
  navigateHistory,
  type HistoryDirection,
} from "../../navigationHistory";
import {
  isVerticalScroll,
  lockSwipeAxis,
  SWIPE_AXIS_LOCK_DISTANCE,
  SWIPE_TRIGGER_DISTANCE,
} from "../HistorySwipeNavigation";

type Bridge = NonNullable<DesktopBridge["forkHistorySwipe"]>;
type Phase = Parameters<Parameters<Bridge["subscribe"]>[0]>[0];
type Release = Extract<Phase, { kind: "end" }>;
type Candidate = Parameters<typeof lockSwipeAxis>[0];
type Tracking = Extract<ReturnType<typeof lockSwipeAxis>, { kind: "tracking" }>;
type Wheel = { event: WheelEvent; path: EventTarget[] };
type Contact = {
  startedAt: number;
  gesture: Candidate | Tracking | null;
  release?: Release;
};
type Feedback = {
  update: (direction: HistoryDirection, progress: number, bounds: Tracking["bounds"]) => void;
  finish: (committed: boolean) => void;
};

const EVENT_CLOCK_TOLERANCE_MS = 4;
const MAX_PENDING_WHEELS = 32;

export function bindNativeHistorySwipe(bridge: Bridge, feedback: Feedback): () => void {
  let contact: Contact | null = null;
  let queued: Wheel[] = [];
  let releaseFrame: number | undefined;

  function clearContact() {
    contact = null;
    queued = [];
    if (releaseFrame !== undefined) window.cancelAnimationFrame(releaseFrame);
    releaseFrame = undefined;
  }

  function cancel() {
    if (contact?.gesture?.kind === "tracking") feedback.finish(false);
    clearContact();
  }

  function release(phase: Release) {
    const swipe = contact?.gesture;
    clearContact();
    if (swipe?.kind !== "tracking") return;

    // Native totals include in-flight wheel events. A last-moment reversal can disarm the swipe.
    const distance = swipe.direction === "back" ? -phase.deltaX : phase.deltaX;
    const committed =
      distance >= SWIPE_TRIGGER_DISTANCE &&
      !isVerticalScroll(phase.travelX, phase.travelY) &&
      canNavigateHistory(swipe.direction);
    if (committed) feedback.update(swipe.direction, 1, swipe.bounds);
    feedback.finish(committed);
    if (committed) navigateHistory(swipe.direction);
  }

  function track({ event, path }: Wheel) {
    if (!contact || event.timeStamp < contact.startedAt - EVENT_CLOCK_TOLERANCE_MS) return;
    if (contact.release && event.timeStamp > contact.release.at + EVENT_CLOCK_TOLERANCE_MS) return;
    if (
      event.ctrlKey ||
      event.shiftKey ||
      event.metaKey ||
      event.altKey ||
      event.deltaMode !== WheelEvent.DOM_DELTA_PIXEL
    ) {
      cancel();
      return;
    }
    if (event.deltaX === 0 && event.deltaY === 0) return;

    let swipe = (contact.gesture ??= {
      kind: "pending",
      // Native swipes come from a trackpad, never from a mouse wheel's notches.
      notchesOnly: false,
      path: [],
      y: event.clientY,
      sumX: 0,
      sumY: 0,
    });
    if (swipe.kind === "pending") {
      swipe.sumX += event.deltaX;
      swipe.sumY += event.deltaY;
      swipe.path.push(...path);
      if (Math.abs(swipe.sumX) + Math.abs(swipe.sumY) < SWIPE_AXIS_LOCK_DISTANCE) return;
      const decision = lockSwipeAxis(swipe);
      if (decision.kind === "ignored") return cancel();
      contact.gesture = swipe = decision;
    } else {
      swipe.distance += swipe.direction === "back" ? -event.deltaX : event.deltaX;
      swipe.travelX += Math.abs(event.deltaX);
      swipe.travelY += Math.abs(event.deltaY);
      if (isVerticalScroll(swipe.travelX, swipe.travelY)) return cancel();
    }
    const progress = Math.max(0, Math.min(1, swipe.distance / SWIPE_TRIGGER_DISTANCE));
    feedback.update(swipe.direction, progress, swipe.bounds);
    if (contact.release) release(contact.release);
  }

  function onWheel(event: WheelEvent) {
    const sample = { event, path: event.composedPath() };
    if (contact) {
      track(sample);
    } else {
      // The first renderer wheel can arrive before AppKit's IPC. Only the next matching
      // native begin can claim it. Keep the queue bounded for mouse input and momentum.
      if (queued.length === MAX_PENDING_WHEELS) queued.shift();
      queued.push(sample);
    }
  }

  const unsubscribe = bridge.subscribe((phase) => {
    // Match the native event's wall time to Chromium's renderer-relative event timestamp.
    const at = performance.now() + (phase.at - Date.now());
    if (phase.kind === "begin") {
      const firstWheels = queued;
      cancel();
      contact = { startedAt: at, gesture: null };
      for (const sample of firstWheels) track(sample);
    } else if (contact && at >= contact.startedAt - EVENT_CLOCK_TOLERANCE_MS) {
      if (phase.kind === "cancel") return cancel();
      if (phase.kind !== "end") return;
      if (contact.gesture?.kind === "tracking") {
        release(phase);
      } else {
        // A very fast swipe can end before the renderer has enough wheel data to claim it.
        contact.release = { ...phase, at };
        releaseFrame ??= window.requestAnimationFrame(() => release(phase));
      }
    }
  });

  window.addEventListener("wheel", onWheel, { capture: true, passive: true });
  window.addEventListener("blur", cancel);
  window.navigation?.addEventListener("currententrychange", cancel);
  return () => {
    clearContact();
    unsubscribe();
    window.removeEventListener("wheel", onWheel, { capture: true });
    window.removeEventListener("blur", cancel);
    window.navigation?.removeEventListener("currententrychange", cancel);
  };
}
