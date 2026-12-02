#ifndef T3_HISTORY_SWIPE_MONITOR_H
#define T3_HISTORY_SWIPE_MONITOR_H

#include <stdint.h>

typedef void (*SwipePhase)(int32_t phase, double at, double deltaX,
                           double travelX, double travelY);

uint64_t t3_start_history_swipe_monitor(uint64_t windowHandle, SwipePhase report);
uint64_t t3_stop_history_swipe_monitor(uint64_t monitor);

#endif
