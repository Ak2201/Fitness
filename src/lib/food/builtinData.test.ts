import { describe, expect, it } from "vitest";
import { searchBuiltin } from "./builtin";
import { BUILTIN_BY_SLUG, BUILTIN_FOODS } from "./builtinData";

describe("built-in food list", () => {
  it("has about 150+ foods with unique slugs, servings and believable numbers", () => {
    expect(BUILTIN_FOODS.length).toBeGreaterThanOrEqual(150);
    expect(BUILTIN_BY_SLUG.size).toBe(BUILTIN_FOODS.length);
    for (const f of BUILTIN_FOODS) {
      expect(f.slug, f.slug).toMatch(/^[a-z0-9-]{2,60}$/);
      expect(f.servings.length, f.slug).toBeGreaterThan(0);
      for (const s of f.servings) expect(s.grams > 0 && s.grams <= 1000, `${f.slug} ${s.label}`).toBe(true);
      const { kcal, protein, carbs, fat } = f.per100g;
      expect(kcal >= 0 && kcal <= 900, f.slug).toBe(true);
      expect(protein + carbs + fat <= 101, f.slug).toBe(true);
      if (kcal > 20) expect(Math.abs(4 * protein + 4 * carbs + 9 * fat - kcal) / kcal, f.slug).toBeLessThan(0.3);
    }
  });
  it("finds everyday foods by the names people type", () => {
    for (const [q, slug] of [
      ["chapati", "roti"],
      ["dal", "dal-tadka"],
      ["idli", "idli"],
      ["chaas", "buttermilk"],
      ["chai", "masala-chai"],
      ["anda", "egg-boiled"],
    ] as const) {
      expect(searchBuiltin(q, BUILTIN_FOODS).map((f) => f.slug), q).toContain(slug);
    }
  });
});
