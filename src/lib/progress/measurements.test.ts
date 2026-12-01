import { describe, expect, it } from "vitest";
import { MEASUREMENT_SITES, measurementSummary, type MeasurementRow } from "./measurements";

const row = (date: string, v: Partial<Record<(typeof MEASUREMENT_SITES)[number], number | null>>): MeasurementRow => ({
  date,
  waist: null,
  chest: null,
  hips: null,
  arm: null,
  thigh: null,
  neck: null,
  ...v,
});

describe("measurementSummary", () => {
  const rows = [
    row("2026-10-01", { waist: 90, arm: 34 }),
    row("2026-11-01", { waist: 88.5, chest: 101 }),
    row("2026-11-30", { waist: 87, arm: 34.6 }),
  ];

  it("gives the latest value per site and the change since the first and since about 4 weeks ago", () => {
    const s = measurementSummary(rows, "2026-12-01");
    const waist = s.find((x) => x.site === "waist")!;
    expect(waist.latest).toEqual({ date: "2026-11-30", cm: 87 });
    expect(waist.sinceStart).toBe(-3);
    expect(waist.since4Weeks).toBe(-1.5); // vs 1 Nov (the last entry on or before 3 Nov)
    expect(waist.points.map((p) => p.cm)).toEqual([90, 88.5, 87]);
  });

  it("sites measured once have no change yet; unmeasured sites are left out", () => {
    const s = measurementSummary(rows, "2026-12-01");
    expect(s.find((x) => x.site === "chest")).toMatchObject({ latest: { cm: 101 }, sinceStart: null, since4Weeks: null });
    expect(s.find((x) => x.site === "hips")).toBeUndefined();
    expect(s.map((x) => x.site)).toEqual(["waist", "chest", "arm"]); // fixed order
  });

  it("no 4-week change when nothing was measured that long ago", () => {
    const s = measurementSummary([row("2026-11-20", { waist: 89 }), row("2026-11-30", { waist: 88 })], "2026-12-01");
    expect(s[0]).toMatchObject({ sinceStart: -1, since4Weeks: null });
  });

  it("works with rows in any order", () => {
    expect(measurementSummary([...rows].reverse(), "2026-12-01")[0].latest.cm).toBe(87);
  });
});
