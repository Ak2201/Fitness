import { describe, expect, it } from "vitest";
import { builtinToItem, searchBuiltin, type BuiltinFood } from "./builtin";
import { weekStrip } from "./dates";
import { MEALS, mealBudgets, unitOptions } from "./nutrition";
import { formatWater, waterDay } from "./water";

describe("mealBudgets", () => {
  it("splits the day 25/10/30/10/25 in whole kcal that add up exactly", () => {
    expect(mealBudgets(2000)).toEqual({ breakfast: 500, morning_snack: 200, lunch: 600, evening_snack: 200, dinner: 500 });
    const odd = mealBudgets(1957);
    expect(MEALS.reduce((t, m) => t + odd[m], 0)).toBe(1957);
    expect(mealBudgets(-5).lunch).toBe(0);
  });
});

const foods: BuiltinFood[] = [
  { slug: "roti", name: "Roti (chapati)", aliases: ["chapati", "phulka", "chapathi"], category: "breads", servings: [{ label: "1 roti", grams: 40 }], per100g: { kcal: 297, protein: 9.8, carbs: 50, fat: 7.5, fiber: 9.7, sodiumMg: 409 } },
  { slug: "sambar", name: "Sambar", aliases: ["sambhar"], category: "dals", servings: [{ label: "1 katori", grams: 150 }], per100g: { kcal: 65, protein: 3, carbs: 9, fat: 2 } },
  { slug: "masala-dosa", name: "Masala dosa", aliases: ["dosa masala"], category: "south", servings: [{ label: "1 dosa", grams: 150 }], per100g: { kcal: 180, protein: 4, carbs: 27, fat: 6 } },
  { slug: "plain-dosa", name: "Plain dosa", aliases: ["sada dosa"], category: "south", servings: [{ label: "1 dosa", grams: 80 }], per100g: { kcal: 165, protein: 4, carbs: 28, fat: 4 } },
];

describe("searchBuiltin", () => {
  it("finds by name, alias and spelling, best match first", () => {
    expect(searchBuiltin("chapati", foods).map((f) => f.slug)).toEqual(["roti"]);
    expect(searchBuiltin("sambhar", foods).map((f) => f.slug)).toEqual(["sambar"]);
    expect(searchBuiltin("dosa", foods).map((f) => f.slug)).toEqual(["masala-dosa", "plain-dosa"]);
    expect(searchBuiltin("Masala Dosa!", foods)[0].slug).toBe("masala-dosa");
    expect(searchBuiltin("d", foods)).toEqual([]);
    expect(searchBuiltin("pizza", foods)).toEqual([]);
  });
  it("becomes a generic food with household servings and extra nutrients", () => {
    const item = builtinToItem(foods[0]);
    expect(item).toMatchObject({ source: "builtin", sourceId: "roti", kind: "generic", note: "approx." });
    expect(item.extra100g).toEqual({ fiber: 9.7, sugar: null, sodiumMg: 409 });
    const roti = unitOptions(item).find((o) => o.label === "1 roti")!;
    expect(roti.gramsPerUnit).toBe(40);
    expect(roti.perUnit.kcal).toBeCloseTo(118.8, 1);
  });
});

describe("water", () => {
  it("totals glasses against the goal", () => {
    expect(waterDay([250, 250, 500], 2500)).toEqual({ ml: 1000, goalMl: 2500, glasses: 4, goalGlasses: 10, progress: 0.4 });
    expect(waterDay([3000], 2500).progress).toBe(1);
    expect(formatWater(1250)).toBe("1.25 L");
    expect(formatWater(750)).toBe("750 ml");
  });
});

describe("weekStrip", () => {
  it("shows Monday to Sunday around the chosen day", () => {
    const days = weekStrip("2026-12-02", "2026-12-03", new Set(["2026-12-01"]));
    expect(days.map((d) => d.date)).toEqual(["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
    expect(days[1]).toMatchObject({ letter: "T", day: 1, logged: true });
    expect(days[2].isSelected).toBe(true);
    expect(days[3].isToday).toBe(true);
    expect(days[4].isFuture).toBe(true);
  });
});
