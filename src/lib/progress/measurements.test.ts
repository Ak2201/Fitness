import { describe, expect, it } from "vitest";
import {

  displayLength,
  formatLength,
  lengthDelta,
  lengthInputToCm,
  lengthRange,
  MEASUREMENT_SITES,
  measurementSummary,
  parseLengthUnit,
  SITE_HINTS,
  SITE_LABELS,
  SITE_RANGES_CM,
  type MeasurementRow,
} from "./measurements";

const row = (date: string, v: Partial<Record<(typeof MEASUREMENT_SITES)[number], number | null>>): MeasurementRow => ({
  date,
  waist: null,
  chest: null,
  hips: null,
  arm: null,
  thigh: null,
  neck: null,
  shoulders: null,
  forearm: null,
  calf: null,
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

describe("measurement sites", () => {
  it("has shoulders, forearm and calf after the original six, each with a label, hint and range", () => {
    expect(MEASUREMENT_SITES).toEqual(["waist", "chest", "hips", "arm", "thigh", "neck", "shoulders", "forearm", "calf"]);
    for (const s of MEASUREMENT_SITES) {
      expect(SITE_LABELS[s]).toBeTruthy();
      expect(SITE_HINTS[s]).toBeTruthy();
      expect(SITE_RANGES_CM[s][0]).toBeLessThan(SITE_RANGES_CM[s][1]);
    }
  });
  it("keeps the new ranges inside the database checks", () => {
    expect(SITE_RANGES_CM.shoulders).toEqual([50, 200]);
    expect(SITE_RANGES_CM.forearm).toEqual([10, 70]);
    expect(SITE_RANGES_CM.calf).toEqual([15, 80]);
  });
  it("summarises the new sites like the others", () => {
    const s = measurementSummary([row("2026-10-01", { calf: 38 }), row("2026-11-30", { calf: 38.5, shoulders: 118 })], "2026-12-01");
    expect(s.map((x) => x.site)).toEqual(["shoulders", "calf"]);
    expect(s.find((x) => x.site === "calf")).toMatchObject({ sinceStart: 0.5, since4Weeks: 0.5, startCm: 38, fourWeeksAgoCm: 38 });
  });
});

describe("length units", () => {
  it("parses the stored unit, falling back to cm", () => {
    expect(parseLengthUnit("in")).toBe("in");
    expect(parseLengthUnit("cm")).toBe("cm");
    expect(parseLengthUnit(null)).toBe("cm");
    expect(parseLengthUnit("ft")).toBe("cm");
  });
  it("shows cm as stored and inches to 0.1", () => {
    expect(displayLength(87.5, "cm")).toBe(87.5);
    expect(displayLength(87.5, "in")).toBe(34.4);
    expect(displayLength(2.54, "in")).toBe(1);
    expect(formatLength(87.5, "cm")).toBe("87.5 cm");
    expect(formatLength(87.6, "in")).toBe("34.5 in");
  });
  it("turns typed values into cm to 0.1", () => {
    expect(lengthInputToCm(88.26, "cm")).toBe(88.3);
    expect(lengthInputToCm(34.5, "in")).toBe(87.6);
    expect(lengthInputToCm(1, "in")).toBe(2.5); // stored to 0.1 cm; still shows as 1.0 in
  });
  it("never drifts: every inch value from 1 to 100 in (0.1 steps) comes back unchanged", () => {
    for (let tenths = 10; tenths <= 1000; tenths++) {
      const inches = tenths / 10;
      const cm = lengthInputToCm(inches, "in");
      expect(displayLength(cm, "in")).toBe(inches);
      // and saving the shown value again stores the same cm
      expect(lengthInputToCm(displayLength(cm, "in"), "in")).toBe(cm);
    }
  });
  it("cm values round-trip exactly", () => {
    for (let tenths = 100; tenths <= 2500; tenths += 7) expect(lengthInputToCm(displayLength(tenths / 10, "cm"), "cm")).toBe(tenths / 10);
  });
  it("changes are the difference of the shown values, so tiles and table agree", () => {
    expect(lengthDelta(90, 87, "cm")).toBe(-3);
    expect(lengthDelta(90, 87.6, "in")).toBe(-0.9); // 35.4 in → 34.5 in
    // 88.1 cm and 88.2 cm both show as 34.7 in, so the change shown is 0, not +0.04
    expect(lengthDelta(88.1, 88.2, "in")).toBe(0);
    // 88.0 cm = 34.6 in, 88.4 cm = 34.8 in: +0.2 in (raw 0.4 / 2.54 = 0.157 would say +0.2 too, but 88.0 → 88.3 shows +0.2, raw +0.1)
    expect(lengthDelta(88, 88.3, "in")).toBe(0.2);
  });
  it("gives a site's range in the user's unit, inside the cm limits", () => {
    expect(lengthRange("waist", "cm")).toEqual([30, 250]);
    const [lo, hi] = lengthRange("waist", "in");
    expect(lo).toBe(11.9);
    expect(hi).toBe(98.4);
    expect(lengthInputToCm(lo, "in")).toBeGreaterThanOrEqual(30);
    expect(lengthInputToCm(hi, "in")).toBeLessThanOrEqual(250);
  });
});
