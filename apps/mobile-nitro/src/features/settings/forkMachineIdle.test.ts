import { describe, expect, it } from "@effect/vitest";

import { IDLE_MINUTES_MAX, parseIdleNumber } from "./forkMachineIdle.ts";

describe("parseIdleNumber", () => {
  it("accepts whole numbers within range and rejects the rest", () => {
    expect(parseIdleNumber(" 55 ", IDLE_MINUTES_MAX)).toBe(55);
    expect(parseIdleNumber("720", IDLE_MINUTES_MAX)).toBe(720);
    expect(parseIdleNumber("721", IDLE_MINUTES_MAX)).toBeNull();
    expect(parseIdleNumber("0", IDLE_MINUTES_MAX)).toBeNull();
    expect(parseIdleNumber("1.5", IDLE_MINUTES_MAX)).toBeNull();
    expect(parseIdleNumber("-3", IDLE_MINUTES_MAX)).toBeNull();
    expect(parseIdleNumber("", IDLE_MINUTES_MAX)).toBeNull();
  });
});
