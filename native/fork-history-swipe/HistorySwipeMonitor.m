#import <AppKit/AppKit.h>
#import <CoreGraphics/CoreGraphics.h>
#include <math.h>
#include <stdint.h>

typedef void (*SwipePhase)(int32_t phase, double at, double deltaX,
                           double travelX, double travelY);

uint64_t t3_start_history_swipe_monitor(uint64_t windowHandle, SwipePhase report) {
  // Electron's macOS native window handle points to its NSView.
  __weak NSView *view = (__bridge NSView *)(void *)(uintptr_t)windowHandle;
  if (!view || !report) return 0;

  __block BOOL active = NO;
  __block double deltaX = 0, travelX = 0, travelY = 0;
  id monitor = [NSEvent addLocalMonitorForEventsMatchingMask:NSEventMaskScrollWheel
      handler:^NSEvent *(NSEvent *event) {
        NSEventPhase phase = event.phase;
        NSWindow *window = view.window;
        if (!window || event.windowNumber != window.windowNumber ||
            event.momentumPhase != NSEventPhaseNone || phase == NSEventPhaseNone) return event;

        NSEventModifierFlags modifiers = NSEventModifierFlagShift | NSEventModifierFlagControl |
                                          NSEventModifierFlagCommand | NSEventModifierFlagOption;
        if (phase == NSEventPhaseBegan) {
          active = event.hasPreciseScrollingDeltas && NSEvent.swipeTrackingFromScrollEventsEnabled &&
                   !(event.modifierFlags & modifiers);
          deltaX = travelX = travelY = 0;
        }
        if (!active) return event;
        if (event.modifierFlags & modifiers) phase = NSEventPhaseCancelled;

        CGEventRef wheel = event.CGEvent;
        if (wheel && phase != NSEventPhaseCancelled) {
          // Chromium uses wheel point deltas, with the opposite sign on the horizontal axis.
          double dx = -(double)CGEventGetIntegerValueField(wheel, kCGScrollWheelEventPointDeltaAxis2);
          double dy = (double)CGEventGetIntegerValueField(wheel, kCGScrollWheelEventPointDeltaAxis1);
          deltaX += dx;
          travelX += fabs(dx);
          travelY += fabs(dy);
        }
        if (phase == NSEventPhaseBegan || phase == NSEventPhaseEnded ||
            phase == NSEventPhaseCancelled) {
          double at = (NSDate.date.timeIntervalSince1970 + event.timestamp -
                NSProcessInfo.processInfo.systemUptime) * 1000;
          report((int32_t)phase, at, deltaX, travelX, travelY);
          if (phase != NSEventPhaseBegan) active = NO;
        }
        return event;
      }];
  return (uint64_t)(uintptr_t)(__bridge_retained void *)monitor;
}

uint64_t t3_stop_history_swipe_monitor(uint64_t monitor) {
  if (monitor) [NSEvent removeMonitor:(__bridge_transfer id)(void *)(uintptr_t)monitor];
  return 0;
}
