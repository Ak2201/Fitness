import { describe, expect, it } from "vitest";
import { shortcutFoodSchema, shortcutHealthSchema, shortcutWeightSchema } from "./shortcuts";

describe("shortcutWeightSchema", () => {
  it("accepts numbers, numeric text and a decimal comma", () => {
    expect(shortcutWeightSchema.parse({ weightKg: 78.4 }).weightKg).toBe(78.4);
    expect(shortcutWeightSchema.parse({ weightKg: "78.4" }).weightKg).toBe(78.4);
    expect(shortcutWeightSchema.parse({ weightKg: "78,4" }).weightKg).toBe(78.4);
    expect(shortcutWeightSchema.parse({ weightKg: 78, date: "2026-12-01" }).date).toBe("2026-12-01");
  });
  it("rejects impossible weights and bad dates", () => {
    expect(shortcutWeightSchema.safeParse({ weightKg: 900 }).success).toBe(false);
    expect(shortcutWeightSchema.safeParse({ weightKg: "heavy" }).success).toBe(false);
    expect(shortcutWeightSchema.safeParse({ weightKg: 80, date: "1/12/2026" }).success).toBe(false);
  });
});

describe("shortcutFoodSchema", () => {
  it("needs a meal and calories; name and macros are optional", () => {
    const r = shortcutFoodSchema.parse({ meal: "Lunch", kcal: "650" });
    expect(r).toEqual({ meal: "lunch", kcal: 650, name: "Quick add", protein: 0, carbs: 0, fat: 0 });
    expect(shortcutFoodSchema.parse({ meal: "snacks", kcal: 120, name: "Apple", carbs: 25 }).meal).toBe("evening_snack");
    expect(shortcutFoodSchema.safeParse({ meal: "brunch", kcal: 100 }).success).toBe(false);
    expect(shortcutFoodSchema.safeParse({ meal: "lunch", kcal: 0 }).success).toBe(false);
    expect(shortcutFoodSchema.safeParse({ meal: "lunch", kcal: 6000 }).success).toBe(false);
  });
});

describe("shortcutHealthSchema", () => {
  it("takes the day's active energy and/or weight from Health", () => {
    expect(shortcutHealthSchema.parse({ activeKcal: "512.6" })).toEqual({ activeKcal: 512.6, weightKg: null, steps: null, workouts: [] });
    expect(shortcutHealthSchema.parse({ weightKg: 79.2, date: "2026-11-30" })).toEqual({ activeKcal: null, weightKg: 79.2, steps: null, workouts: [], date: "2026-11-30" });
    // Health returns an empty value when there's no sample: treat as "nothing"
    expect(shortcutHealthSchema.parse({ activeKcal: 400, weightKg: "" }).weightKg).toBe(null);
    expect(shortcutHealthSchema.safeParse({}).success).toBe(false);
    expect(shortcutHealthSchema.safeParse({ activeKcal: 20000 }).success).toBe(false);
  });

  it("takes steps and Watch workouts as Shortcuts sends them", () => {
    const v = shortcutHealthSchema.parse({
      activeKcal: 600,
      steps: "10 432".replace(" ", ""),
      workouts: [{ type: "Running", start: "2026-12-01T07:00:00+05:30", minutes: "31,5 min", kcal: "" }],
    });
    expect(v.steps).toBe(10432);
    expect(v.workouts).toEqual([{ type: "Running", start: "2026-12-01T07:00:00+05:30", minutes: 31.5, kcal: null }]);
    // No workouts today: Shortcuts sends an empty value
    expect(shortcutHealthSchema.parse({ activeKcal: 1, workouts: "" }).workouts).toEqual([]);
    // Workouts alone are enough
    expect(shortcutHealthSchema.safeParse({ workouts: [{ type: "Walking", start: "2026-12-01T08:00:00Z", minutes: 20 }] }).success).toBe(true);
    expect(shortcutHealthSchema.safeParse({ activeKcal: 1, steps: 2.5 }).success).toBe(false);
    expect(shortcutHealthSchema.safeParse({ workouts: [{ type: "Walking", start: "2026-12-01T08:00:00Z", minutes: 0 }] }).success).toBe(false);
  });
});
