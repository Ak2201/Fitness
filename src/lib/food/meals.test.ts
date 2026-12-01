import { describe, expect, it } from "vitest";
import { itemFromLog, mealItemsSchema, rowsFromItems, summarise, type LogSnapshot } from "./meals";

const log = (over: Partial<LogSnapshot> = {}): LogSnapshot => ({
  name: "Oats",
  brand: null,
  note: null,
  source: "usda",
  source_id: "123456",
  quantity: 50,
  unit: "g",
  grams_per_unit: 1,
  unit_kcal: 3.8,
  unit_protein: 0.13,
  unit_carbs: 0.67,
  unit_fat: 0.07,
  ...over,
});

describe("itemFromLog", () => {
  it("keeps the per-unit nutrition snapshot and the amount, not the totals", () => {
    const it1 = itemFromLog(log());
    expect(it1).toEqual({
      name: "Oats",
      brand: null,
      note: null,
      source: "usda",
      sourceId: "123456",
      quantity: 50,
      unit: "g",
      gramsPerUnit: 1,
      perUnit: { kcal: 3.8, protein: 0.13, carbs: 0.67, fat: 0.07 },
    });
  });
  it("database numerics arrive as strings and are converted", () => {
    const it1 = itemFromLog(log({ quantity: "2" as unknown as number, unit_kcal: "70.5" as unknown as number }));
    expect(it1.quantity).toBe(2);
    expect(it1.perUnit.kcal).toBe(70.5);
  });
  it("quick adds have no source id", () => {
    expect(itemFromLog(log({ source: "quick_add", source_id: null })).sourceId).toBeNull();
  });
});

describe("rowsFromItems", () => {
  it("the server recomputes totals from per-unit × quantity and rebuilds the source link", () => {
    const [row] = rowsFromItems([itemFromLog(log())], { userId: "u1", date: "2026-12-01", meal: "breakfast" });
    expect(row).toMatchObject({
      user_id: "u1",
      logged_on: "2026-12-01",
      meal: "breakfast",
      name: "Oats",
      source: "usda",
      source_id: "123456",
      source_url: "https://fdc.nal.usda.gov/food-details/123456/nutrients",
      quantity: 50,
      unit_kcal: 3.8,
      calories: 190,
      protein_g: 6.5,
      carbs_g: 33.5,
      fat_g: 3.5,
    });
  });
  it("an entry over 10,000 kcal is refused rather than silently changed", () => {
    expect(() => rowsFromItems([itemFromLog(log({ quantity: 5000, unit_kcal: 9 }))], { userId: "u", date: "2026-12-01", meal: "lunch" })).toThrow(/10,000/);
  });
});

describe("mealItemsSchema", () => {
  it("accepts stored items and rejects tampered ones", () => {
    const ok = [itemFromLog(log())];
    expect(mealItemsSchema.safeParse(ok).success).toBe(true);
    expect(mealItemsSchema.safeParse([]).success).toBe(false);
    expect(mealItemsSchema.safeParse([{ ...ok[0], perUnit: { ...ok[0].perUnit, kcal: -1 } }]).success).toBe(false);
    expect(mealItemsSchema.safeParse([{ ...ok[0], source: "made-up" }]).success).toBe(false);
  });
});

describe("summarise", () => {
  it("totals a meal for the list", () => {
    const items = [itemFromLog(log()), itemFromLog(log({ name: "Milk", unit: "cup", quantity: 1, grams_per_unit: 240, unit_kcal: 122, unit_protein: 8, unit_carbs: 12, unit_fat: 4.8 }))];
    expect(summarise(items)).toEqual({ count: 2, kcal: 312, protein: 14.5, carbs: 45.5, fat: 8.3 });
  });
});
