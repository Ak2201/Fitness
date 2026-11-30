import { describe, expect, it } from "vitest";
import { splitByDayType } from "./dayTypes";

const weekly = (r: ReturnType<typeof splitByDayType>, liftingDays: number) =>
  r.training.calories * liftingDays + r.rest.calories * (7 - liftingDays);

describe("splitByDayType (training vs rest days)", () => {
  it("moves carbs from rest days to training days", () => {
    const r = splitByDayType({ calorieTarget: 2209, carbG: 271, liftingDays: 4, sex: "male" });
    expect(r).toEqual({
      training: { calories: 2397, carbG: 318 },
      rest: { calories: 1957, carbG: 208 },
      shifted: true,
      reduced: false,
    });
  });

  it.each([1, 2, 3, 4, 5, 6])("keeps the weekly total (within rounding) for %i lifting days", (days) => {
    const r = splitByDayType({ calorieTarget: 2500, carbG: 300, liftingDays: days, sex: "female" });
    expect(Math.abs(weekly(r, days) - 2500 * 7)).toBeLessThanOrEqual(4 * days);
    expect(r.training.calories).toBeGreaterThan(r.rest.calories);
  });

  it("only carbs move: calorie change equals carb change × 4", () => {
    const r = splitByDayType({ calorieTarget: 2400, carbG: 280, liftingDays: 3, sex: "male" });
    expect(r.training.calories - 2400).toBe((r.training.carbG - 280) * 4);
    expect(2400 - r.rest.calories).toBe((280 - r.rest.carbG) * 4);
  });

  it("the gap between day types is about 20% of the target", () => {
    const r = splitByDayType({ calorieTarget: 2000, carbG: 250, liftingDays: 3, sex: "male" });
    expect(r.training.calories - r.rest.calories).toBeGreaterThan(380);
    expect(r.training.calories - r.rest.calories).toBeLessThan(420);
  });

  it("never pushes rest days below the safe minimum (reduces the shift instead)", () => {
    const r = splitByDayType({ calorieTarget: 1600, carbG: 180, liftingDays: 3, sex: "male" });
    expect(r.rest.calories).toBe(1500);
    expect(r.reduced).toBe(true);
    expect(r.shifted).toBe(true);
  });

  it("doesn't split when the target is already at or below the minimum", () => {
    const r = splitByDayType({ calorieTarget: 1150, carbG: 120, liftingDays: 3, sex: "female" });
    expect(r.training).toEqual(r.rest);
    expect(r.training.calories).toBe(1150);
    expect(r.shifted).toBe(false);
  });

  it("never takes more carbs than exist on rest days", () => {
    const r = splitByDayType({ calorieTarget: 2400, carbG: 20, liftingDays: 3, sex: "male" });
    expect(r.rest.carbG).toBe(0);
    expect(r.reduced).toBe(true);
  });

  it("no split with 0 or 7 lifting days", () => {
    for (const days of [0, 7]) {
      const r = splitByDayType({ calorieTarget: 2200, carbG: 250, liftingDays: days, sex: "male" });
      expect(r).toEqual({
        training: { calories: 2200, carbG: 250 },
        rest: { calories: 2200, carbG: 250 },
        shifted: false,
        reduced: false,
      });
    }
  });

  it("rejects invalid input", () => {
    expect(() => splitByDayType({ calorieTarget: 0, carbG: 100, liftingDays: 3, sex: "male" })).toThrow(RangeError);
    expect(() => splitByDayType({ calorieTarget: 2000, carbG: 100, liftingDays: 8, sex: "male" })).toThrow(RangeError);
  });
});
