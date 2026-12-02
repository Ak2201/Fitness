import { describe, expect, it } from "vitest";
import {
  barcodeSchema,
  customFoodSchema,
  makeLogFoodSchema,
  makeQuickAddSchema,
  searchQuerySchema,
  updateQuantitySchema,
} from "./food";

const TODAY = "2026-12-01";
const logSchema = makeLogFoodSchema(TODAY);
const valid = {
  date: TODAY,
  meal: "lunch",
  source: "usda",
  sourceId: "2707427",
  name: "Dal",
  brand: null,
  note: null,
  unit: { label: "1 cup (240 g)", gramsPerUnit: 240, perUnit: { kcal: 348, protein: 20.6, carbs: 46.1, fat: 10.3 } },
  quantity: 1.5,
};
const paths = (r: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) =>
  r.success ? [] : r.error!.issues.map((i) => i.path.join("."));

describe("log food schema", () => {
  it("accepts a valid entry", () => expect(logSchema.safeParse(valid).success).toBe(true));

  it("accepts weightless custom servings", () => {
    const roti = { ...valid, source: "custom", sourceId: "1b4e28ba-2fa1-11d2-883f-0016d3cca427", unit: { label: "1 piece", gramsPerUnit: null, perUnit: { kcal: 120, protein: 3, carbs: 18, fat: 3.5 } } };
    expect(logSchema.safeParse(roti).success).toBe(true);
  });

  it.each([
    ["meal", { meal: "brunch" }],
    ["source", { source: "quick_add" }],
    ["sourceId", { sourceId: "../etc" }],
    ["quantity", { quantity: 0 }],
    ["quantity", { quantity: -1 }],
    ["date", { date: "2027-01-01" }],
    ["date", { date: "2025-11-01" }],
    ["name", { name: " " }],
  ])("rejects bad %s", (path, patch) => {
    expect(paths(logSchema.safeParse({ ...valid, ...patch }))).toContain(path);
  });

  it("rejects nutrition that can't fit the weight", () => {
    expect(paths(logSchema.safeParse({ ...valid, unit: { ...valid.unit, perUnit: { ...valid.unit.perUnit, kcal: 4000 } } }))).toContain("unit");
    expect(paths(logSchema.safeParse({ ...valid, unit: { ...valid.unit, perUnit: { kcal: 300, protein: 200, carbs: 100, fat: 0 } } }))).toContain("unit");
  });

  it("rejects absurd entries over 10,000 kcal", () => {
    expect(paths(logSchema.safeParse({ ...valid, quantity: 40 }))).toContain("quantity");
  });

  it("ignores any totals the client tries to send", () => {
    const r = logSchema.safeParse({ ...valid, calories: 1, totals: { kcal: 1 } });
    expect(r.success && !("calories" in r.data) && !("totals" in r.data)).toBe(true);
  });
});

describe("quick add", () => {
  const qa = makeQuickAddSchema(TODAY);
  it("needs calories; macros optional; default name", () => {
    const r = qa.safeParse({ date: TODAY, meal: "evening_snack", kcal: 250 });
    expect(r.success && r.data.name).toBe("Quick add");
    expect(qa.safeParse({ date: TODAY, meal: "evening_snack", kcal: 0 }).success).toBe(false);
    expect(qa.safeParse({ date: TODAY, meal: "evening_snack", name: "Chai", kcal: 90, protein: 3 }).success).toBe(true);
  });
});

describe("custom foods", () => {
  const roti = { name: "Roti", servingLabel: "1 piece", gramsPerServing: 40, kcal: 120, protein: 3, carbs: 18, fat: 3.5 };
  it("accepts with or without grams", () => {
    expect(customFoodSchema.safeParse(roti).success).toBe(true);
    expect(customFoodSchema.safeParse({ ...roti, gramsPerServing: null }).success).toBe(true);
  });
  it("rejects macros heavier than the serving", () => {
    expect(customFoodSchema.safeParse({ ...roti, gramsPerServing: 10 }).success).toBe(false);
  });
  it("needs a name and serving description", () => {
    expect(customFoodSchema.safeParse({ ...roti, name: "" }).success).toBe(false);
    expect(customFoodSchema.safeParse({ ...roti, servingLabel: "" }).success).toBe(false);
  });
});

describe("misc", () => {
  it("search needs 2–80 characters", () => {
    expect(searchQuerySchema.safeParse("a").success).toBe(false);
    expect(searchQuerySchema.safeParse("  dal ").success).toBe(true);
    expect(searchQuerySchema.safeParse("x".repeat(81)).success).toBe(false);
  });
  it("barcodes are 6–14 digits", () => {
    expect(barcodeSchema.safeParse("8901058000290").success).toBe(true);
    expect(barcodeSchema.safeParse("12ab5678").success).toBe(false);
  });
  it("update needs a uuid and positive quantity", () => {
    expect(updateQuantitySchema.safeParse({ id: "1b4e28ba-2fa1-11d2-883f-0016d3cca427", quantity: 2 }).success).toBe(true);
    expect(updateQuantitySchema.safeParse({ id: "nope", quantity: 2 }).success).toBe(false);
  });
});
