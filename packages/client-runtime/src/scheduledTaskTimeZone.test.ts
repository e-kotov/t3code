import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { nextLocalHour, scheduleTimeZoneLabel } from "./scheduledTaskTimeZone.ts";

const originalTimeZone = process.env.TZ;

afterEach(() => {
  process.env.TZ = originalTimeZone;
});

describe("nextLocalHour", () => {
  it("rounds to the next local hour in a half-hour offset zone", () => {
    process.env.TZ = "Asia/Kolkata";
    // 10:10 IST; rounding to the UTC hour would suggest 10:30.
    expect(nextLocalHour(Date.parse("2026-03-10T04:40:00Z")).toISOString()).toBe(
      "2026-03-10T05:30:00.000Z",
    );
  });

  it("skips a half-hour daylight saving gap", () => {
    process.env.TZ = "Australia/Lord_Howe";
    // 01:10 local before 02:00 jumps to 02:30; suggest 03:00, not 02:30.
    expect(nextLocalHour(Date.parse("2026-10-03T14:40:00Z")).toISOString()).toBe(
      "2026-10-03T16:00:00.000Z",
    );
  });
});

describe("scheduleTimeZoneLabel", () => {
  it("keeps GMT offsets when Hermes emits the zone name in several parts", () => {
    const parts = vi.spyOn(Intl.DateTimeFormat.prototype, "formatToParts").mockReturnValue([
      { type: "day", value: "2" },
      { type: "literal", value: ", " },
      { type: "timeZoneName", value: "GMT" },
      { type: "literal", value: "+" },
      { type: "literal", value: "1" },
    ]);
    try {
      expect(scheduleTimeZoneLabel("Europe/Berlin", "2027-01-02T12:00:00Z")).toBe("GMT+1");
    } finally {
      parts.mockRestore();
    }
  });

  it("preserves UTC and rejects an unknown zone", () => {
    expect(scheduleTimeZoneLabel("UTC")).toBe("UTC");
    expect(scheduleTimeZoneLabel("Invalid/Zone")).toBeUndefined();
  });

  it("labels each run with its own seasonal offset and falls back to the generic name", () => {
    const zone = "America/Los_Angeles";
    expect(scheduleTimeZoneLabel(zone, "2026-01-15T17:00:00Z")).toBe("PST");
    expect(scheduleTimeZoneLabel(zone, "2026-07-15T17:00:00Z")).toBe("PDT");
    expect(scheduleTimeZoneLabel(zone)).toBe("PT");
    expect(scheduleTimeZoneLabel(zone, "2026-01-16T17:00:00Z")).toBe("PST");
  });
});
