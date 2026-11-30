import { describe, expect, it } from "vitest";
import { calcCalorieTarget } from "./calorieTarget";

describe("calcCalorieTarget", () => {
  it("maintain keeps TDEE and ignores rate", () => {
    expect(calcCalorieTarget(2650, "maintain", 0.5)).toEqual({
      calories: 2650,
      dailyDelta: 0,
      flags: [],
    });
  });

  it("lose 0.5 kg/week -> 550 kcal deficit", () => {
    expect(calcCalorieTarget(2650, "lose", 0.5)).toEqual({
      calories: 2100,
      dailyDelta: -550,
      flags: [],
    });
  });

  it("caps the deficit at 1000 kcal/day and flags it", () => {
    const r = calcCalorieTarget(2650, "lose", 1.0); // raw 1100
    expect(r.calories).toBe(1650);
    expect(r.dailyDelta).toBe(-1000);
    expect(r.flags).toContain("DEFICIT_CAPPED");
  });

  it("deficit of exactly 1000 is not flagged as capped", () => {
    const r = calcCalorieTarget(2650, "lose", 1000 / 1100);
    expect(r.dailyDelta).toBe(-1000);
    expect(r.flags).not.toContain("DEFICIT_CAPPED");
  });

  it("gain 0.25 kg/week -> 275 kcal surplus", () => {
    expect(calcCalorieTarget(2650, "gain", 0.25)).toEqual({
      calories: 2925,
      dailyDelta: 275,
      flags: [],
    });
  });

  it("caps the surplus at 500 kcal/day and flags it", () => {
    const r = calcCalorieTarget(2650, "gain", 1);
    expect(r.dailyDelta).toBe(500);
    expect(r.flags).toContain("SURPLUS_CAPPED");
  });

  it("rate 0 on lose means no deficit", () => {
    expect(calcCalorieTarget(2000, "lose", 0).calories).toBe(2000);
  });

  it("rounds to whole kcal", () => {
    expect(Number.isInteger(calcCalorieTarget(2759.3, "lose", 0.33).calories)).toBe(true);
  });

  it("rejects negative rate and non-positive TDEE", () => {
    expect(() => calcCalorieTarget(2000, "lose", -0.5)).toThrow(RangeError);
    expect(() => calcCalorieTarget(0, "maintain", 0)).toThrow(RangeError);
  });
});
