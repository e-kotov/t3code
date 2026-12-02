#include "../HistorySwipeMonitor.h"

uint64_t t3_start_history_swipe_monitor(uint64_t windowHandle, SwipePhase report) {
  if (windowHandle != 42 || !report) return 0;
  report(1, 1000, 0, 0, 0);
  report(8, 1020, -320, 340, 12);
  report(1, 1040, 0, 0, 0);
  report(8, 1060, 300, 310, 10);
  report(1, 1080, 0, 0, 0);
  report(16, 1100, 0, 0, 0);
  return windowHandle;
}

uint64_t t3_stop_history_swipe_monitor(uint64_t monitor) {
  return monitor;
}
