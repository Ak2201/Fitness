import { describe, expect, it } from "vitest";
import { buildPlan, type PlanInput } from "./buildPlan";

const TODAY = "2026-12-01";

const cut: PlanInput = {
  sex: "male",
  dateOfBirth: "1996-06-15", // 30
  heightCm: 180,
  weightKg: 80,
  activityLevel: "moderate",
  goal: "lose",
  targetWeightKg: 72,
  timelineWeeks: 16,
};

describe("buildPlan", () => {
  it("builds a full cut plan from hand-calculated values", () => {
    // BMR 1780; TDEE 1780*1.55 = 2759; rate 0.5 -> -550 -> 2209
    // protein uses target weight for a cut: 72*2 = 144 g; fat 2209*.25/9 = 61 g; carbs (2209-576-549)/4 = 271
    expect(buildPlan(cut, TODAY)).toEqual({
      ageYears: 30,
      bmr: 1780,
      tdee: 2759,
      calorieTarget: 2209,
      dailyDelta: -550,
      proteinG: 144,
      fatG: 61,
      carbG: 271,
      targetWeightKg: 72,
      weeklyRateKg: 0.5,
      timelineWeeks: 16,
      targetDate: "2027-03-23",
      flags: [],
    });
  });

  it("maintain has no deficit, no target date", () => {
    const p = buildPlan(
      { ...cut, goal: "maintain", targetWeightKg: undefined, timelineWeeks: undefined },
      TODAY,
    );
    expect(p.calorieTarget).toBe(p.tdee);
    expect(p.weeklyRateKg).toBe(0);
    expect(p.targetDate).toBeNull();
    expect(p.targetWeightKg).toBe(80);
  });

  it("derives target weight from body fat target", () => {
    const p = buildPlan(
      { ...cut, targetWeightKg: undefined, bodyFatPct: 25, targetBodyFatPct: 15, timelineWeeks: 20 },
      TODAY,
    );
    expect(p.targetWeightKg).toBe(70.6);
    expect(p.weeklyRateKg).toBe(0.47);
  });

  it("flags (does not clamp) a target below safe minimum calories", () => {
    const p = buildPlan(
      {
        sex: "female",
        dateOfBirth: "1990-01-01",
        heightCm: 155,
        weightKg: 55,
        activityLevel: "sedentary",
        goal: "lose",
        targetWeightKg: 50,
        timelineWeeks: 6,
      },
      TODAY,
    );
    // BMR = 550 + 968.75 - 180 - 161 = 1177.75; TDEE 1413; rate 0.83 -> -913 -> 500
    expect(p.calorieTarget).toBeLessThan(1200);
    expect(p.flags).toContain("BELOW_SAFE_MINIMUM");
    expect(p.flags).toContain("AGGRESSIVE_RATE");
  });

  it("collects cap + under-18 flags without duplicates", () => {
    const p = buildPlan(
      { ...cut, dateOfBirth: "2010-01-01", targetWeightKg: 70, timelineWeeks: 8 },
      TODAY,
    );
    expect(p.flags).toEqual(expect.arrayContaining(["DEFICIT_CAPPED", "UNDER_18", "AGGRESSIVE_RATE"]));
    expect(new Set(p.flags).size).toBe(p.flags.length);
  });

  it("requires a target and timeline for lose/gain", () => {
    expect(() => buildPlan({ ...cut, targetWeightKg: undefined }, TODAY)).toThrow();
    expect(() => buildPlan({ ...cut, timelineWeeks: undefined }, TODAY)).toThrow();
  });
});
