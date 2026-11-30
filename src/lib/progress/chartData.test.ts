import { describe, expect, it } from "vitest";
import { buildWeightSeries, dateFromDay, dayNumber, weightDomain } from "./chartData";

const entries = Array.from({ length: 20 }, (_, i) => ({
  date: `2026-11-${String(i + 10).padStart(2, "0")}`,
  weightKg: Math.round((80 - i * 0.07) * 10) / 10,
}));

describe("buildWeightSeries", () => {
  it("filters by range and keeps averages computed from all data", () => {
    const { rows } = buildWeightSeries(entries, "30", "2026-11-29");
    expect(rows).toHaveLength(20);
    expect(rows[0]).toMatchObject({ date: "2026-11-10", weight: 80, avg: 80 });
    const week = buildWeightSeries(entries, "all", "2026-11-29").rows;
    expect(week.at(-1)!.avg).toBeLessThan(week[0].avg);
  });

  it("short ranges drop older points", () => {
    expect(buildWeightSeries([{ date: "2026-08-01", weightKg: 90 }, ...entries], "90", "2026-11-29").rows[0].date).toBe("2026-11-10");
  });

  it("adds trend values along the fitted line", () => {
    const { rows, trend } = buildWeightSeries(entries, "all", "2026-11-29");
    expect(trend!.kgPerWeek).toBeLessThan(0);
    expect(rows[0].trend).toBe(trend!.start.weightKg);
    expect(rows.at(-1)!.trend).toBe(trend!.end.weightKg);
  });

  it("no trend with too little data", () => {
    const { rows, trend } = buildWeightSeries(entries.slice(0, 2), "all", "2026-11-11");
    expect(trend).toBeNull();
    expect(rows.every((r) => r.trend === null)).toBe(true);
  });
});

describe("helpers", () => {
  it("day numbers round-trip", () => expect(dateFromDay(dayNumber("2026-11-29"))).toBe("2026-11-29"));
  it("domain includes the target with padding", () => {
    const { rows } = buildWeightSeries(entries, "all", "2026-11-29");
    expect(weightDomain(rows, 72)).toEqual([71, 81]);
    expect(weightDomain([], null)).toEqual([0, 100]);
  });
});
