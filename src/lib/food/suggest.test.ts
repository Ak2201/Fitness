import { describe, expect, it } from "vitest";
import { builtinToItem, type BuiltinFood } from "./builtin";
import { BUILTIN_BY_SLUG, BUILTIN_FOODS } from "./builtinData";
import type { RecentFood } from "./recent";
import { builtinCandidates, frequentCandidates, gapCandidates, gapLink, resolveGapPick, slotForHour, suggestGapFoods, type GapCandidate } from "./suggest";
import { gapPickSchema } from "@/lib/validation/food";

const food = (slug: string, category: string, kcal: number, protein: number, servings: { label: string; grams: number }[] = [{ label: "1 serving", grams: 100 }]): BuiltinFood => ({
  slug,
  name: slug,
  aliases: [],
  category,
  servings,
  per100g: { kcal, protein, carbs: 10, fat: 5 },
});

const recent = (sourceId: string | null, name: string, perUnit: { kcal: number; protein: number }, lastQuantity = 1, unit = "1 bowl"): RecentFood => ({
  key: `custom:${sourceId ?? name.toLowerCase()}`,
  item: {
    source: "custom",
    sourceId: sourceId ?? `custom:${name.toLowerCase()}`,
    name,
    brand: null,
    kind: "generic",
    note: null,
    per100g: null,
    servings: [{ label: unit, grams: null, nutrition: { ...perUnit, carbs: 10, fat: 5 } }],
  },
  lastUnit: unit,
  lastQuantity,
});

describe("slotForHour", () => {
  it("maps the time of day to a meal", () => {
    expect(slotForHour(7)).toBe("breakfast");
    expect(slotForHour(11)).toBe("morning_snack");
    expect(slotForHour(13)).toBe("lunch");
    expect(slotForHour(16)).toBe("evening_snack");
    expect(slotForHour(20)).toBe("dinner");
    expect(slotForHour(2)).toBe("dinner");
  });
});

describe("suggestGapFoods", () => {
  const list = builtinCandidates([
    food("rice", "Rice", 130, 2.7),
    food("chicken", "Non-veg", 165, 31),
    food("paneer", "Dairy", 265, 18, [
      { label: "50 g", grams: 50 },
      { label: "100 g", grams: 100 },
    ]),
    food("dal", "Dals", 120, 7),
    food("tikka", "Non-veg", 160, 25),
    food("ghee", "Fats", 900, 0, [{ label: "1 tsp", grams: 5 }]),
  ]);

  it("picks the most protein per kcal when protein is short, one per category", () => {
    const r = suggestGapFoods({ kcalLeft: 380, proteinLeft: 40, candidates: list });
    expect(r.status).toBe("ideas");
    expect(r.mode).toBe("protein");
    // chicken (0.188 g/kcal) beats tikka (same category, skipped); then paneer, then dal.
    expect(r.ideas.map((i) => i.key)).toEqual(["builtin:chicken", "builtin:paneer", "builtin:dal"]);
    const chicken = r.ideas[0];
    expect(chicken).toMatchObject({ kcal: 165, protein: 31, servingLabel: "1 serving", pick: "builtin:chicken", unitLabel: "1 serving", quantity: 1 });
    expect(chicken.why).toBe("+31 g protein, fits your 380 kcal left");
    // Paneer takes the biggest serving that fits (100 g = 265 kcal).
    expect(r.ideas[1]).toMatchObject({ servingLabel: "100 g", kcal: 265 });
  });

  it("only suggests amounts that fit the kcal left, with 5% leeway", () => {
    const r = suggestGapFoods({ kcalLeft: 160, proteinLeft: 40, candidates: list });
    // 165 kcal chicken fits 160 × 1.05 = 168; paneer drops to the 50 g serving (133 kcal).
    expect(r.ideas.map((i) => `${i.key} ${i.kcal}`)).toEqual(["builtin:chicken 165", "builtin:paneer 133", "builtin:dal 120"]);
    expect(r.ideas.every((i) => i.kcal <= 160 * 1.05)).toBe(true);
  });

  it("uses the meal's share as a soft size cap", () => {
    const r = suggestGapFoods({ kcalLeft: 900, proteinLeft: 40, slotBudget: 140, candidates: list });
    expect(r.ideas.every((i) => i.kcal <= 150 * 1.05)).toBe(true);
    expect(r.ideas[0].why).toBe("+9 g protein, fits your 900 kcal left");
  });

  it("suggests light foods when protein is already met", () => {
    const r = suggestGapFoods({ kcalLeft: 300, proteinLeft: 2, candidates: list });
    expect(r.mode).toBe("light");
    expect(r.ideas.map((i) => i.key)).toEqual(["builtin:dal", "builtin:rice", "builtin:paneer"]);
    expect(r.ideas[0].why).toBe("Light at 120 kcal, fits your 300 kcal left");
    expect(r.ideas[2].kcal).toBe(133);
  });

  it("never suggests condiments like ghee", () => {
    const r = suggestGapFoods({ kcalLeft: 2000, proteinLeft: -5, candidates: list });
    expect(r.ideas.some((i) => i.key === "builtin:ghee")).toBe(false);
  });

  it("says you're close when less than 80 kcal is left", () => {
    for (const kcalLeft of [79, 40, 0]) {
      const r = suggestGapFoods({ kcalLeft, proteinLeft: 30, candidates: list });
      expect(r.status).toBe("close");
      expect(r.ideas).toEqual([]);
      expect(r.message).toMatch(/close to your target/);
    }
  });

  it("is kind and suggests nothing when over target", () => {
    const r = suggestGapFoods({ kcalLeft: -250, proteinLeft: 10, candidates: list });
    expect(r.status).toBe("over");
    expect(r.ideas).toEqual([]);
    expect(r.message).toContain("250 kcal");
    expect(r.message).not.toMatch(/bad|fail|cheat|guilt/i);
  });

  it("says so when nothing fits", () => {
    const r = suggestGapFoods({ kcalLeft: 90, proteinLeft: 30, candidates: builtinCandidates([food("biryani", "Rice", 200, 8)]) });
    expect(r.status).toBe("none");
    expect(r.ideas).toEqual([]);
    expect(r.message).toMatch(/90 kcal/);
  });

  it("breaks ties by list order and is deterministic", () => {
    const tied = builtinCandidates([food("a", "X", 100, 10), food("b", "Y", 100, 10), food("c", "Z", 100, 10), food("d", "W", 100, 10)]);
    const r1 = suggestGapFoods({ kcalLeft: 500, proteinLeft: 50, candidates: tied });
    const r2 = suggestGapFoods({ kcalLeft: 500, proteinLeft: 50, candidates: tied });
    expect(r1.ideas.map((i) => i.key)).toEqual(["builtin:a", "builtin:b", "builtin:c"]);
    expect(r2).toEqual(r1);
  });

  it("skips foods with too little protein to matter when protein is short", () => {
    const r = suggestGapFoods({ kcalLeft: 500, proteinLeft: 50, candidates: builtinCandidates([food("apple", "Fruit", 52, 0.3)]) });
    expect(r.status).toBe("none");
  });
});

describe("frequent foods", () => {
  it("come first, use the usual amount, and drop to one when the usual is too much", () => {
    const freq = [recent("11111111-2222-3333-4444-555555555555", "Protein oats", { kcal: 150, protein: 15 }, 2)];
    const r = suggestGapFoods({ kcalLeft: 200, proteinLeft: 30, candidates: gapCandidates(freq, [food("chicken", "Non-veg", 165, 31)]) });
    expect(r.ideas[0]).toMatchObject({ key: "builtin:chicken" });
    expect(r.ideas[1]).toMatchObject({ name: "Protein oats", quantity: 1, servingLabel: "1 bowl", kcal: 150, pick: "custom:11111111-2222-3333-4444-555555555555" });

    const r2 = suggestGapFoods({ kcalLeft: 400, proteinLeft: 30, candidates: gapCandidates(freq, []) });
    expect(r2.ideas[0]).toMatchObject({ quantity: 2, servingLabel: "2 × 1 bowl", kcal: 300, protein: 30 });
  });

  it("skips foods without a stable id (no food names in links)", () => {
    expect(frequentCandidates([recent(null, "Mum's dal", { kcal: 100, protein: 10 })])).toEqual([]);
  });

  it("are not repeated when they're also built-in", () => {
    const fromLog: RecentFood = {
      key: "builtin:egg-boiled",
      item: { source: "builtin", sourceId: "egg-boiled", name: "Boiled egg", brand: null, kind: "generic", note: "approx.", per100g: { kcal: 155, protein: 12.6, carbs: 1, fat: 11 }, servings: [{ label: "1 egg", grams: 50 }] },
      lastUnit: "1 egg",
      lastQuantity: 2,
    };
    const cands = gapCandidates([fromLog], BUILTIN_FOODS);
    expect(cands.filter((c: GapCandidate) => c.item.source === "builtin" && c.item.sourceId === "egg-boiled")).toHaveLength(1);
    expect(cands[0].amounts[0]).toEqual({ unitLabel: "1 egg", quantity: 2 });
  });
});

describe("links", () => {
  it("every idea's link parses back with the pick schema", () => {
    const r = suggestGapFoods({ kcalLeft: 600, proteinLeft: 60, slotBudget: 500, candidates: gapCandidates([], BUILTIN_FOODS) });
    expect(r.ideas.length).toBe(3);
    for (const idea of r.ideas) {
      const url = new URL(gapLink(idea, "dinner", "2026-12-22"), "http://x");
      expect(url.pathname).toBe("/food/add");
      expect(url.searchParams.get("meal")).toBe("dinner");
      expect(url.searchParams.get("date")).toBe("2026-12-22");
      const parsed = gapPickSchema.safeParse({ pick: url.searchParams.get("pick"), unit: url.searchParams.get("unit"), qty: url.searchParams.get("qty") });
      expect(parsed.success).toBe(true);
      expect(parsed.data).toMatchObject({ source: idea.pick.split(":")[0], sourceId: idea.pick.split(":")[1], unitLabel: idea.unitLabel, quantity: idea.quantity });
    }
  });

  it("built-in suggestions with real data favour protein foods", () => {
    const r = suggestGapFoods({ kcalLeft: 400, proteinLeft: 50, candidates: gapCandidates([], BUILTIN_FOODS) });
    expect(r.ideas.every((i) => i.protein >= 5)).toBe(true);
    expect(r.ideas[0].key).toBe("builtin:whey-protein");
  });
});

describe("gapPickSchema", () => {
  it("accepts source:id with an amount", () => {
    expect(gapPickSchema.parse({ pick: "builtin:egg-boiled", unit: "1 egg", qty: "2" })).toEqual({ source: "builtin", sourceId: "egg-boiled", unitLabel: "1 egg", quantity: 2 });
  });
  it("drops a bad amount but keeps the food", () => {
    expect(gapPickSchema.parse({ pick: "custom:abc-123", unit: ["a", "b"], qty: "-3" })).toEqual({ source: "custom", sourceId: "abc-123", unitLabel: undefined, quantity: undefined });
  });
  it("rejects unknown sources, odd ids, arrays and missing picks", () => {
    for (const pick of ["quick_add:x", "builtin:", "builtin:a b", "builtin:x:y", "<script>", ["builtin:roti"], undefined]) {
      expect(gapPickSchema.safeParse({ pick }).success).toBe(false);
    }
  });
});

describe("resolveGapPick", () => {
  const lists = {
    builtins: BUILTIN_BY_SLUG,
    recent: [recent("abc-123", "Oats bowl", { kcal: 200, protein: 8 })],
    frequent: [],
    customFoods: [{ id: "def-456", name: "Protein bar", serving_label: "1 bar", grams_per_serving: null, kcal: 210, protein_g: 20, carbs_g: 22, fat_g: 7 }],
  };
  it("finds built-ins, logged foods and My foods on the server", () => {
    expect(resolveGapPick(gapPickSchema.parse({ pick: "builtin:roti", unit: "2 rotis", qty: "1" }), lists)).toMatchObject({
      item: { source: "builtin", sourceId: "roti", name: "Roti (chapati)" },
      initial: { unitLabel: "2 rotis", quantity: 1 },
    });
    expect(resolveGapPick(gapPickSchema.parse({ pick: "custom:abc-123" }), lists)).toEqual({ item: lists.recent[0].item });
    expect(resolveGapPick(gapPickSchema.parse({ pick: "custom:def-456" }), lists)?.item.name).toBe("Protein bar");
  });
  it("gives null for unknown foods", () => {
    expect(resolveGapPick(null, lists)).toBeNull();
    expect(resolveGapPick(gapPickSchema.parse({ pick: "builtin:not-a-food" }), lists)).toBeNull();
    expect(resolveGapPick(gapPickSchema.parse({ pick: "usda:12345" }), lists)).toBeNull();
  });
});

describe("review fixes", () => {
  const gramFood: RecentFood = {
    key: "usda:171077",
    item: { source: "usda", sourceId: "171077", name: "Chicken breast", brand: null, kind: "generic", note: null, per100g: { kcal: 165, protein: 31, carbs: 0, fat: 3.6 }, servings: [] },
    lastUnit: "g",
    lastQuantity: 150,
  };

  it("round-trips a gram-logged frequent food over 100 g, without the unit in the link", () => {
    const r = suggestGapFoods({ kcalLeft: 400, proteinLeft: 40, candidates: gapCandidates([gramFood], []) });
    expect(r.ideas[0]).toMatchObject({ servingLabel: "150 g", quantity: 150, kcal: 248 });
    const url = new URL(gapLink(r.ideas[0], "lunch", "2026-12-22"), "http://x");
    expect(url.searchParams.has("unit")).toBe(false);
    const pick = gapPickSchema.parse({ pick: url.searchParams.get("pick"), unit: url.searchParams.get("unit"), qty: url.searchParams.get("qty") });
    const resolved = resolveGapPick(pick, { builtins: BUILTIN_BY_SLUG, recent: [], frequent: [gramFood], customFoods: [] });
    expect(resolved).toEqual({ item: gramFood.item, initial: { unitLabel: "g", quantity: 150 } });
  });

  it("ignores a unit label sent for a non built-in food", () => {
    const pick = gapPickSchema.parse({ pick: "usda:171077", unit: "1 bucket", qty: "2" });
    expect(resolveGapPick(pick, { builtins: BUILTIN_BY_SLUG, recent: [], frequent: [gramFood], customFoods: [] })?.initial).toEqual({ unitLabel: "g", quantity: 2 });
  });

  it("keeps toppings out even when they're frequent, and applies one per category", () => {
    const logged = (slug: string, unit: string): RecentFood => {
      const item = builtinToItem(BUILTIN_BY_SLUG.get(slug)!);
      return { key: `builtin:${slug}`, item, lastUnit: unit, lastQuantity: 1 };
    };
    const ghee = BUILTIN_FOODS.find((f) => f.category === "Fats")!;
    const cands = frequentCandidates([logged(ghee.slug, ghee.servings[0].label)], BUILTIN_FOODS);
    expect(cands).toEqual([]);
    const fruits = BUILTIN_FOODS.filter((f) => f.category === "Fruit").slice(0, 2);
    const both = frequentCandidates(
      fruits.map((f) => logged(f.slug, f.servings[0].label)),
      BUILTIN_FOODS,
    );
    expect(both.map((c) => c.category)).toEqual(["Fruit", "Fruit"]);
    const r = suggestGapFoods({ kcalLeft: 600, proteinLeft: 0, candidates: both });
    expect(r.ideas).toHaveLength(1);
  });

  it("rounds what's left like the rings and words near-fits honestly", () => {
    expect(suggestGapFoods({ kcalLeft: 79.6, proteinLeft: 10, candidates: [] }).status).toBe("none");
    expect(suggestGapFoods({ kcalLeft: 79.4, proteinLeft: 10, candidates: [] }).status).toBe("close");
    expect(suggestGapFoods({ kcalLeft: -0.4, proteinLeft: 10, candidates: [] }).status).toBe("close");
    const r = suggestGapFoods({ kcalLeft: 160, proteinLeft: 40, candidates: builtinCandidates([food("chicken", "Non-veg", 165, 31)]) });
    expect(r.ideas[0].why).toBe("+31 g protein, close to your 160 kcal left");
  });
});
