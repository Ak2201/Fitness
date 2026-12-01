import { describe, expect, it } from "vitest";
import { recipeLogRow, recipeNutrition } from "./recipes";
import type { MealItem } from "./meals";

const item = (over: Partial<MealItem>): MealItem => ({
  name: "Rice",
  brand: null,
  note: null,
  source: "usda",
  sourceId: "1",
  quantity: 300,
  unit: "g",
  gramsPerUnit: 1,
  perUnit: { kcal: 1.3, protein: 0.027, carbs: 0.28, fat: 0.003 },
  ...over,
});
const dal = [
  item({}),
  item({ name: "Lentils", quantity: 200, perUnit: { kcal: 3.5, protein: 0.25, carbs: 0.6, fat: 0.01 } }),
  item({ name: "Ghee", unit: "tbsp", quantity: 1, gramsPerUnit: 14, perUnit: { kcal: 123, protein: 0, carbs: 0, fat: 14 } }),
];

describe("recipeNutrition", () => {
  it("adds up the ingredients and divides by servings", () => {
    const n = recipeNutrition(dal, 4);
    expect(n.total).toEqual({ kcal: 1213, protein: 58.1, carbs: 204, fat: 16.9 });
    expect(n.perServing).toEqual({ kcal: 303.3, protein: 14.5, carbs: 51, fat: 4.2 });
    expect(n.gramsPerServing).toBe(128.5); // (300 + 200 + 14) / 4
  });
  it("no weight per serving when an ingredient has no gram weight", () => {
    expect(recipeNutrition([item({ unit: "piece", gramsPerUnit: null, perUnit: { kcal: 120, protein: 3, carbs: 18, fat: 3.5 }, quantity: 2 })], 2).gramsPerServing).toBeNull();
  });
});

describe("recipeLogRow", () => {
  it("logs servings with the per-serving snapshot; totals recomputed", () => {
    const row = recipeLogRow({ id: "2c5ea4c0-4067-11e9-8bad-9b1deb4d3b7d", name: "Dal rice", servings: 4, ingredients: dal }, { userId: "u1", date: "2026-12-02", meal: "dinner", servings: 1.5 });
    expect(row).toMatchObject({
      user_id: "u1",
      logged_on: "2026-12-02",
      meal: "dinner",
      name: "Dal rice",
      source: "recipe",
      source_id: "2c5ea4c0-4067-11e9-8bad-9b1deb4d3b7d",
      source_url: null,
      quantity: 1.5,
      unit: "serving",
      unit_kcal: 303.3,
      calories: 455,
      protein_g: 21.8,
    });
  });
  it("refuses over 10,000 kcal in one entry", () => {
    expect(() => recipeLogRow({ id: "x", name: "Feast", servings: 1, ingredients: dal }, { userId: "u", date: "2026-12-02", meal: "dinner", servings: 9 })).toThrow(/10,000/);
  });
});
