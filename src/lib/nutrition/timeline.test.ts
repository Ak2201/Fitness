import { describe, expect, it } from "vitest";
import { projectTimeline, weeklyRateFromTimeline } from "./timeline";

describe("projectTimeline", () => {
  it("80 -> 72 kg at 0.5 kg/week takes 16 weeks", () => {
    expect(projectTimeline(80, 72, 0.5, "2026-12-01")).toEqual({
      weeks: 16,
      targetDate: "2027-03-23",
    });
  });

  it("works for weight gain", () => {
    expect(projectTimeline(60, 63, 0.25, "2026-01-01")).toEqual({
      weeks: 12,
      targetDate: "2026-03-26",
    });
  });

  it("rounds partial weeks up", () => {
    expect(projectTimeline(80, 79, 0.3, "2026-12-01").weeks).toBe(4);
  });

  it("already at target -> 0 weeks, today", () => {
    expect(projectTimeline(70, 70, 0.5, "2026-12-01")).toEqual({
      weeks: 0,
      targetDate: "2026-12-01",
    });
  });

  it("zero rate with a gap -> no projection", () => {
    expect(projectTimeline(80, 72, 0, "2026-12-01")).toEqual({
      weeks: null,
      targetDate: null,
    });
  });

  it("rejects malformed dates and negative rates", () => {
    expect(() => projectTimeline(80, 72, 0.5, "12/01/2026")).toThrow(RangeError);
    expect(() => projectTimeline(80, 72, -0.5, "2026-12-01")).toThrow(RangeError);
  });
});

describe("weeklyRateFromTimeline", () => {
  it("is the absolute change per week, 2 dp", () => {
    expect(weeklyRateFromTimeline(80, 72, 16)).toBe(0.5);
    expect(weeklyRateFromTimeline(60, 63, 12)).toBe(0.25);
    expect(weeklyRateFromTimeline(80, 75, 12)).toBe(0.42);
  });

  it("rejects non-positive weeks", () => {
    expect(() => weeklyRateFromTimeline(80, 72, 0)).toThrow(RangeError);
  });
});
