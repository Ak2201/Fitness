import { describe, expect, it, vi } from "vitest";
import { customFoodToItem, escapeLike } from "./custom";
import { searchAllSources } from "./search";
import type { FoodItem } from "./types";

const item = (o: Partial<FoodItem>): FoodItem => ({
  source: "usda",
  sourceId: "1",
  name: "X",
  brand: null,
  kind: "generic",
  note: null,
  per100g: { kcal: 100, protein: 1, carbs: 1, fat: 1 },
  servings: [],
  ...o,
});

const roti = customFoodToItem({ id: "c1", name: "Roti", serving_label: "1 piece", grams_per_serving: null, kcal: 120, protein_g: 3, carbs_g: 18, fat_g: 3.5 });

describe("searchAllSources", () => {
  it("orders: my foods, generic, then branded from both sources mixed", async () => {
    const r = await searchAllSources("dal", {
      custom: [roti],
      usda: async () => [item({ sourceId: "b1", kind: "branded", name: "UB1" }), item({ sourceId: "g1", name: "Dal" }), item({ sourceId: "b2", kind: "branded", name: "UB2" })],
      off: async () => [item({ source: "off", sourceId: "12345678", kind: "branded", name: "OFF1" })],
    });
    expect(r.items.map((i) => i.name)).toEqual(["Roti", "Dal", "UB1", "OFF1", "UB2"]);
    expect(r.unavailable).toEqual([]);
  });

  it("built-in foods come first", async () => {
    const r = await searchAllSources("dal", {
      builtin: [item({ source: "builtin", sourceId: "dal-tadka", name: "Dal tadka" })],
      custom: [roti],
      usda: async () => [item({ sourceId: "g1", name: "Dal" })],
      off: async () => [],
    });
    expect(r.items.map((i) => i.name)).toEqual(["Dal tadka", "Roti", "Dal"]);
  });

  it("still returns results when one source fails", async () => {
    const r = await searchAllSources("dal", {
      custom: [],
      usda: async () => {
        throw new Error("USDA 503");
      },
      off: async () => [item({ source: "off", sourceId: "12345678", kind: "branded" })],
    });
    expect(r.unavailable).toEqual(["usda"]);
    expect(r.items).toHaveLength(1);
  });

  it("treats a slow source as unavailable", async () => {
    vi.useFakeTimers();
    const pending = searchAllSources("dal", {
      custom: [],
      usda: async () => [item({})],
      off: () => new Promise(() => {}), // never resolves
      timeoutMs: 4000,
    });
    await vi.advanceTimersByTimeAsync(4001);
    const r = await pending;
    vi.useRealTimers();
    expect(r.unavailable).toEqual(["off"]);
    expect(r.items).toHaveLength(1);
  });

  it("removes duplicates and caps the list", async () => {
    const many = Array.from({ length: 60 }, (_, i) => item({ sourceId: String(i) }));
    const r = await searchAllSources("x", { custom: [], usda: async () => [...many, many[0]], off: async () => [] });
    expect(r.items).toHaveLength(40);
    expect(new Set(r.items.map((i) => i.sourceId)).size).toBe(40);
  });
});

describe("customFoodToItem", () => {
  it("weightless serving carries its own nutrition", () => {
    expect(roti).toMatchObject({ source: "custom", sourceId: "c1", per100g: null, servings: [{ label: "1 piece", grams: null, nutrition: { kcal: 120 } }] });
  });
  it("with grams, nutrition is derived per 100 g", () => {
    const r = customFoodToItem({ id: "c2", name: "Idli", serving_label: "1 idli", grams_per_serving: 40, kcal: 58, protein_g: 2, carbs_g: 12, fat_g: 0.2 });
    expect(r.per100g).toEqual({ kcal: 145, protein: 5, carbs: 30, fat: 0.5 });
    expect(r.servings).toEqual([{ label: "1 idli (40 g)", grams: 40 }]);
  });
});

describe("escapeLike", () => {
  it("escapes wildcards", () => expect(escapeLike("50%_off\\")).toBe("50\\%\\_off\\\\"));
});
