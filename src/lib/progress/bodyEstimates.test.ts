import { describe, expect, it } from "vitest";
import { bmi, bodyEstimates, ffmi, healthyWeightRange, navyBodyFat, type BodyEstimateInput } from "./bodyEstimates";
import type { MeasurementRow } from "./measurements";

const row = (date: string, v: Partial<Omit<MeasurementRow, "date">>): MeasurementRow => ({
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

/*
 * Expected Navy values are computed from the published US Navy (Hodgdon & Beckett 1984) equations below and
 * cross-checked between the cm and inch forms (no third-party calculator result was available to copy offline):
 *   men, inches:   %BF = 86.010·log10(waist − neck) − 70.041·log10(height) + 36.76
 *   women, inches: %BF = 163.205·log10(waist + hips − neck) − 97.684·log10(height) − 78.387
 *   men, cm:       %BF = 495 / (1.0324 − 0.19077·log10(waist − neck) + 0.15456·log10(height)) − 450
 *   women, cm:     %BF = 495 / (1.29579 − 0.35004·log10(waist + hips − neck) + 0.22100·log10(height)) − 450
 */
describe("navyBodyFat", () => {
  it("men in inches: 70 in tall, 34 in waist, 15 in neck → 17.5 %", () => {
    expect(navyBodyFat({ sex: "male", height: 70, waist: 34, neck: 15, unit: "in" })).toBeCloseTo(17.51, 2);
  });
  it("women in inches: 65 in tall, 30 in waist, 38 in hips, 13 in neck → 28.6 %", () => {
    expect(navyBodyFat({ sex: "female", height: 65, waist: 30, hips: 38, neck: 13, unit: "in" })).toBeCloseTo(28.56, 2);
  });
  it("men in cm: 180 cm tall, 90 cm waist, 40 cm neck → 18.4 %", () => {
    expect(navyBodyFat({ sex: "male", height: 180, waist: 90, neck: 40, unit: "cm" })).toBeCloseTo(18.37, 2);
  });
  it("women in cm: 165 cm tall, 70 cm waist, 95 cm hips, 32 cm neck → 24.9 %", () => {
    expect(navyBodyFat({ sex: "female", height: 165, waist: 70, hips: 95, neck: 32, unit: "cm" })).toBeCloseTo(24.86, 2);
  });
  it("the cm and inch versions agree within half a percent for the same body", () => {
    const cm = navyBodyFat({ sex: "male", height: 70 * 2.54, waist: 34 * 2.54, neck: 15 * 2.54, unit: "cm" })!;
    const inch = navyBodyFat({ sex: "male", height: 70, waist: 34, neck: 15, unit: "in" })!;
    expect(Math.abs(cm - inch)).toBeLessThan(0.5);
    const f1 = navyBodyFat({ sex: "female", height: 165, waist: 70, hips: 95, neck: 32, unit: "cm" })!;
    const f2 = navyBodyFat({ sex: "female", height: 165 / 2.54, waist: 70 / 2.54, hips: 95 / 2.54, neck: 32 / 2.54, unit: "in" })!;
    expect(Math.abs(f1 - f2)).toBeLessThan(0.5);
  });
  it("needs hips for women, and a waist bigger than the neck", () => {
    expect(navyBodyFat({ sex: "female", height: 165, waist: 70, neck: 32, unit: "cm" })).toBeNull();
    expect(navyBodyFat({ sex: "male", height: 180, waist: 40, neck: 40, unit: "cm" })).toBeNull();
    expect(navyBodyFat({ sex: "male", height: 0, waist: 90, neck: 40, unit: "cm" })).toBeNull();
  });
});

describe("bmi and healthy weight", () => {
  it("80 kg at 1.80 m → BMI 24.7; healthy range 59.9–80.7 kg (18.5–24.9)", () => {
    expect(bmi(80, 180)).toBeCloseTo(24.69, 2);
    const [lo, hi] = healthyWeightRange(180);
    expect(lo).toBeCloseTo(59.94, 2);
    expect(hi).toBeCloseTo(80.68, 2);
  });
});

describe("ffmi", () => {
  it("80 kg, 1.80 m, 15 % fat → 68 kg lean, FFMI 21.0 (normalised to 1.8 m: the same)", () => {
    const r = ffmi(80, 180, 15);
    expect(r.leanKg).toBeCloseTo(68, 5);
    expect(r.ffmi).toBeCloseTo(20.99, 2);
    expect(r.normalized).toBeCloseTo(20.99, 2);
  });
  it("normalises shorter people up and taller people down (+6.1 per metre below 1.8 m)", () => {
    const r = ffmi(70, 170, 15);
    expect(r.normalized).toBeCloseTo(r.ffmi + 0.61, 5);
  });
});

const base: BodyEstimateInput = {
  sex: "male",
  heightCm: 180,
  ageYears: 30,
  weighIns: [
    { date: "2026-12-01", weightKg: 82, bodyFatPct: null },
    { date: "2026-12-20", weightKg: 80, bodyFatPct: null },
  ],
  measurements: [row("2026-11-01", { waist: 92, neck: 40 }), row("2026-12-10", { waist: 90, neck: 40 })],
};

describe("bodyEstimates", () => {
  it("gives the Navy estimate from the latest complete measurement day, its trend, BMI and FFMI", () => {
    const e = bodyEstimates(base);
    expect(e.navy).toMatchObject({ status: "ok", date: "2026-12-10", pct: 18.4, low: false });
    expect(e.trend.map((t) => t.date)).toEqual(["2026-11-01", "2026-12-10"]);
    expect(e.bmi).toMatchObject({ status: "ok", bmi: 24.7, weightDate: "2026-12-20", adult: true, band: "healthy" });
    expect(e.bmi.status === "ok" && e.bmi.healthyKg).toEqual([59.9, 80.7]);
    expect(e.ffmi).toMatchObject({ status: "ok", source: "navy", bodyFatPct: 18.4 });
  });

  it("only counts days where all the needed sites were measured (trend skips the others)", () => {
    const e = bodyEstimates({ ...base, measurements: [row("2026-11-01", { waist: 92 }), row("2026-11-02", { neck: 40 })] });
    expect(e.navy).toEqual({ status: "same-day" });
    expect(e.trend).toEqual([]);
  });

  it("says which inputs are missing", () => {
    expect(bodyEstimates({ ...base, measurements: [] }).navy).toEqual({ status: "missing", need: ["waist", "neck"] });
    expect(bodyEstimates({ ...base, sex: "female" }).navy).toEqual({ status: "missing", need: ["hips"] });
    expect(bodyEstimates({ ...base, sex: null }).navy).toEqual({ status: "missing", need: ["sex"] });
    const noHeight = bodyEstimates({ ...base, heightCm: null });
    expect(noHeight.navy).toEqual({ status: "missing", need: ["height"] });
    expect(noHeight.bmi).toEqual({ status: "missing", need: ["height"] });
    expect(noHeight.ffmi).toEqual({ status: "missing", need: ["height"] });
    expect(bodyEstimates({ ...base, weighIns: [] }).bmi).toEqual({ status: "missing", need: ["weight"] });
  });

  it("reports measurements that can't give an estimate instead of hiding them", () => {
    const e = bodyEstimates({ ...base, measurements: [row("2026-12-10", { waist: 38, neck: 40 })] });
    expect(e.navy).toEqual({ status: "invalid", date: "2026-12-10" });
  });

  it("FFMI uses the newest body-fat number: one entered on a weigh-in beats an older Navy estimate", () => {
    const e = bodyEstimates({ ...base, weighIns: [...base.weighIns, { date: "2026-12-22", weightKg: 79, bodyFatPct: 14 }] });
    expect(e.ffmi).toMatchObject({ status: "ok", source: "entered", bodyFatPct: 14, date: "2026-12-22" });
    // Lean mass from the weight logged with that body-fat number.
    expect(e.ffmi.status === "ok" && e.ffmi.leanKg).toBeCloseTo(67.9, 5);
  });

  it("FFMI without measurements works from an entered body-fat number; with neither it says so", () => {
    const entered = bodyEstimates({ ...base, measurements: [], weighIns: [{ date: "2026-12-01", weightKg: 80, bodyFatPct: 20 }] });
    expect(entered.ffmi).toMatchObject({ status: "ok", source: "entered", ffmi: 19.8 });
    expect(bodyEstimates({ ...base, measurements: [] }).ffmi).toEqual({ status: "missing", need: ["bodyFat"] });
  });

  it("flags very low results without clamping them", () => {
    const lean = bodyEstimates({
      ...base,
      measurements: [row("2026-12-10", { waist: 68, neck: 42 })],
      weighIns: [{ date: "2026-12-20", weightKg: 55, bodyFatPct: null }],
    });
    expect(lean.navy.status === "ok" && lean.navy.low).toBe(true);
    expect(lean.navy.status === "ok" && lean.navy.pct).toBeLessThan(6);
    expect(lean.bmi).toMatchObject({ status: "ok", bmi: 17, band: "below" });
    // An impossible body-fat number still gives an FFMI, but it is marked doubtful (lean mass would exceed weight).
    expect(lean.ffmi).toMatchObject({ status: "ok", doubtful: true });
    expect(bodyEstimates(base).ffmi).toMatchObject({ doubtful: false });
    const woman = bodyEstimates({ ...base, sex: "female", measurements: [row("2026-12-10", { waist: 60, hips: 82, neck: 34 })] });
    expect(woman.navy.status === "ok" && woman.navy.pct).toBeLessThan(14);
    expect(woman.navy.status === "ok" && woman.navy.low).toBe(true);
    expect(bodyEstimates({ ...base, weighIns: [{ date: "2026-12-20", weightKg: 95, bodyFatPct: null }] }).bmi).toMatchObject({ band: "above" });
  });

  it("under 18: BMI shown with no adult range or band, and no FFMI", () => {
    const e = bodyEstimates({ ...base, ageYears: 16, weighIns: [{ date: "2026-12-20", weightKg: 50, bodyFatPct: 12 }] });
    expect(e.bmi).toMatchObject({ status: "ok", adult: false, healthyKg: null, band: null });
    expect(e.ffmi).toEqual({ status: "minor" });
    expect(e.navy.status === "ok" && e.navy.adult).toBe(false);
  });

  it("works the same whatever order rows arrive in", () => {
    const a = bodyEstimates(base);
    const b = bodyEstimates({ ...base, weighIns: [...base.weighIns].reverse(), measurements: [...base.measurements].reverse() });
    expect(b).toEqual(a);
  });
});
