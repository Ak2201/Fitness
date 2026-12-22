import { describe, expect, it } from "vitest";
import {
  caloriesRemaining,
  defaultSelection,
  groupByMeal,
  sumMacros,
  targetForDate,
  totalsFor,
  unitOptions,
} from "./nutrition";
import { createRateLimiter } from "./rateLimit";
import { recentFoods, type LogRowForRecent } from "./recent";
import type { FoodItem } from "./types";
import { sourceUrl } from "./urls";

const dal: FoodItem = {
  source: "usda",
  sourceId: "2707427",
  name: "Dal",
  brand: null,
  kind: "generic",
  note: null,
  per100g: { kcal: 145, protein: 8.6, carbs: 19.2, fat: 4.3 },
  servings: [{ label: "1 cup (240 g)", grams: 240 }],
};
const roti: FoodItem = {
  source: "custom",
  sourceId: "c1",
  name: "Roti",
  brand: null,
  kind: "generic",
  note: null,
  per100g: null,
  servings: [{ label: "1 piece", grams: null, nutrition: { kcal: 120, protein: 3, carbs: 18, fat: 3.5 } }],
};

describe("unitOptions + totals", () => {
  it("offers grams and the food's servings", () => {
    const opts = unitOptions(dal);
    expect(opts.map((o) => o.label)).toEqual(["g", "1 cup (240 g)"]);
    expect(totalsFor(opts[0].perUnit, 150)).toEqual({ kcal: 217.5, protein: 12.9, carbs: 28.8, fat: 6.5 });
    expect(totalsFor(opts[1].perUnit, 1.5)).toEqual({ kcal: 522, protein: 31, carbs: 69.1, fat: 15.5 });
  });

  it("supports weightless servings that carry their own nutrition", () => {
    const opts = unitOptions(roti);
    expect(opts).toHaveLength(1);
    expect(opts[0]).toMatchObject({ label: "1 piece", gramsPerUnit: null });
    expect(totalsFor(opts[0].perUnit, 2)).toEqual({ kcal: 240, protein: 6, carbs: 36, fat: 7 });
  });

  it("defaults to 1 serving, or 100 g when there are no servings", () => {
    expect(defaultSelection(unitOptions(dal))).toEqual({ key: "s0", quantity: 1 });
    expect(defaultSelection(unitOptions({ ...dal, servings: [] }))).toEqual({ key: "g", quantity: 100 });
  });
});

describe("day totals and targets", () => {
  it("sums and groups by meal", () => {
    const rows = [
      { meal: "breakfast", kcal: 300, protein: 20, carbs: 30, fat: 10 },
      { meal: "lunch", kcal: 600.4, protein: 30, carbs: 70, fat: 20 },
      { meal: "breakfast", kcal: 100, protein: 1, carbs: 20, fat: 0.5 },
      { meal: "brunch", kcal: 999, protein: 0, carbs: 0, fat: 0 },
    ];
    const g = groupByMeal(rows);
    expect(g.breakfast).toHaveLength(2);
    expect(g.dinner).toEqual([]);
    expect(sumMacros(g.breakfast)).toEqual({ kcal: 400, protein: 21, carbs: 50, fat: 10.5 });
  });

  const plan = {
    calorie_target: 2209,
    protein_g: 144,
    fat_g: 61,
    carb_g: 271,
    training_day_calories: 2397,
    rest_day_calories: 1957,
    training_day_carb_g: 318,
    rest_day_carb_g: 208,
  };

  it("uses training-day targets on lifting days and rest-day targets otherwise", () => {
    expect(targetForDate("2026-11-30", plan, [1, 3, 5])).toMatchObject({ calories: 2397, carbG: 318, dayType: "training" }); // Monday
    expect(targetForDate("2026-12-01", plan, [1, 3, 5])).toMatchObject({ calories: 1957, carbG: 208, dayType: "rest" }); // Tuesday
    expect(targetForDate("2026-12-06", plan, [1, 3, 5]).dayType).toBe("rest"); // Sunday
  });

  it("falls back to the plain target without a program or day types", () => {
    expect(targetForDate("2026-11-30", plan, null)).toMatchObject({ calories: 2209, dayType: null });
    expect(targetForDate("2026-11-30", { ...plan, training_day_calories: null }, [1])).toMatchObject({ calories: 2209 });
  });

  it("calories remaining can go negative", () => {
    expect(caloriesRemaining(2000, 1500.4)).toBe(500);
    expect(caloriesRemaining(2000, 2300)).toBe(-300);
  });
});

describe("recentFoods", () => {
  const row = (o: Partial<LogRowForRecent>): LogRowForRecent => ({
    source: "usda",
    source_id: "2707427",
    name: "Dal",
    brand: null,
    unit: "1 cup (240 g)",
    grams_per_unit: 240,
    unit_kcal: 348,
    unit_protein: 20.6,
    unit_carbs: 46.1,
    unit_fat: 10.3,
    quantity: 1,
    ...o,
  });

  it("dedupes, keeps order, skips quick add, and rebuilds per-100 g", () => {
    const r = recentFoods([
      row({}),
      row({ source: "quick_add", source_id: null, name: "Quick add" }),
      row({ quantity: 2 }),
      row({ source: "custom", source_id: "c1", name: "Roti", unit: "1 piece", grams_per_unit: null, unit_kcal: 120, unit_protein: 3, unit_carbs: 18, unit_fat: 3.5 }),
    ]);
    expect(r.map((x) => x.item.name)).toEqual(["Dal", "Roti"]);
    expect(r[0].item.per100g?.kcal).toBe(145);
    expect(r[0].lastQuantity).toBe(1);
    expect(unitOptions(r[1].item)[0].perUnit.kcal).toBe(120);
  });

  it("keeps the fibre, sugar and sodium snapshot so re-logging from Recent shows them", () => {
    const [dal] = recentFoods([row({ unit_fiber_g: 18, unit_sugar_g: null, unit_sodium_mg: 600 })]);
    expect(dal.item.extra100g).toEqual({ fiber: 7.5, sugar: null, sodiumMg: 250 });
    const serving = unitOptions(dal.item).find((o) => o.label === "1 cup (240 g)")!;
    expect(serving.extraPerUnit).toEqual({ fiber: 18, sugar: null, sodiumMg: 600 });
    expect(recentFoods([row({})])[0].item.extra100g).toBeNull();
    const noWeight = recentFoods([row({ source: "custom", source_id: "c1", grams_per_unit: null, unit_fiber_g: 3 })])[0];
    expect(noWeight.item.extra100g).toBeNull();
  });

  it("respects the limit", () => {
    const rows = Array.from({ length: 30 }, (_, i) => row({ source_id: String(i) }));
    expect(recentFoods(rows, 5)).toHaveLength(5);
  });
});

describe("sourceUrl", () => {
  it("builds links only for valid ids", () => {
    expect(sourceUrl("usda", "2707427")).toBe("https://fdc.nal.usda.gov/food-details/2707427/nutrients");
    expect(sourceUrl("off", "8901058000290")).toBe("https://world.openfoodfacts.org/product/8901058000290");
    expect(sourceUrl("usda", "javascript:alert(1)")).toBeNull();
    expect(sourceUrl("custom", "c1")).toBeNull();
  });
});

describe("createRateLimiter", () => {
  it("allows up to the limit per window, per key", () => {
    const check = createRateLimiter({ limit: 3, windowMs: 60_000 });
    expect([0, 1, 2].map((t) => check("u1", t).ok)).toEqual([true, true, true]);
    expect(check("u1", 3)).toEqual({ ok: false, retryAfterSeconds: 60 });
    expect(check("u2", 3).ok).toBe(true);
    expect(check("u1", 60_001).ok).toBe(true);
  });
});

describe("frequentFoods", () => {
  const row = (name: string): LogRowForRecent => ({ source: "builtin", source_id: name, name, brand: null, unit: "1 roti", grams_per_unit: 40, unit_kcal: 119, unit_protein: 3.9, unit_carbs: 20, unit_fat: 3, quantity: 2 });
  it("orders by how often a food was logged, keeps once-only foods out", async () => {
    const { frequentFoods } = await import("./recent");
    const rows = [row("idli"), row("roti"), row("roti"), row("dal"), row("idli"), row("roti"), row("poha")];
    expect(frequentFoods(rows).map((f) => f.item.name)).toEqual(["roti", "idli"]);
  });
});
