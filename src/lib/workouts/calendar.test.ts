import { describe, expect, it } from "vitest";
import { calendarWeeks, weekStreak } from "./calendar";

describe("calendarWeeks", () => {
  it("rows of Mon–Sun ending with the week containing today", () => {
    const w = calendarWeeks("2026-12-02", 2); // Wednesday
    expect(w).toEqual([
      ["2026-11-23", "2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28", "2026-11-29"],
      ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"],
    ]);
  });
});

describe("weekStreak", () => {
  it("counts consecutive weeks with a workout; this week may still be empty", () => {
    expect(weekStreak("2026-12-02", [])).toBe(0);
    expect(weekStreak("2026-12-02", ["2026-12-01", "2026-11-24", "2026-11-17"])).toBe(3);
    expect(weekStreak("2026-12-02", ["2026-11-24", "2026-11-17"])).toBe(2); // nothing yet this week
    expect(weekStreak("2026-12-02", ["2026-12-01", "2026-11-10"])).toBe(1); // gap breaks it
  });
});
