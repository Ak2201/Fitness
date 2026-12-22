import { describe, expect, it } from "vitest";
import { calendarWeeks, monthGrid, weekStreak } from "./calendar";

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

describe("monthGrid", () => {
  it("Mon–Sun rows covering the month, days outside it are null", () => {
    const g = monthGrid("2026-12"); // 1 Dec 2026 is a Tuesday
    expect(g[0]).toEqual([null, "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
    expect(g.at(-1)).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", null, null, null]);
    expect(g.flat().filter(Boolean)).toHaveLength(31);
  });
  it("handles February in a leap year", () => {
    expect(monthGrid("2028-02").flat().filter(Boolean)).toHaveLength(29);
  });
});

describe("monthGrid with Sunday first", () => {
  it("starts rows on Sunday", () => {
    const g = monthGrid("2026-12", "sun"); // 1 Dec 2026 is a Tuesday
    expect(g[0]).toEqual([null, null, "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"]);
    expect(g.flat().filter(Boolean)).toHaveLength(31);
  });
  it("a month starting on Sunday has no lead cells", () => {
    expect(monthGrid("2026-11", "sun")[0][0]).toBe("2026-11-01");
    expect(monthGrid("2026-11", "mon")[0][6]).toBe("2026-11-01");
  });
});
