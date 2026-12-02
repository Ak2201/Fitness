import type { FoodItem, Macros, Nutrients } from "./types";

/**
 * Built-in foods (common Indian dishes with household servings). Values are typical published
 * figures (IFCT 2017 / USDA) per 100 g as eaten; home recipes vary, so they're labelled approximate.
 */
export interface BuiltinFood {
  slug: string;
  name: string;
  /** Other names and spellings people type ("chapati", "phulka"). */
  aliases: string[];
  category: string;
  servings: { label: string; grams: number }[];
  per100g: Macros & Partial<Nutrients>;
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** How well one name matches the query (0 = not at all). Every query word must appear. */
function score(name: string, q: string, words: string[]): number {
  const n = norm(name);
  if (!words.every((w) => n.includes(w))) return 0;
  if (n === q) return 100;
  if (n.startsWith(q)) return 80;
  if (n.split(" ").some((part) => part.startsWith(words[0]))) return 60;
  return 40;
}

/** Best matches first (name beats alias by a little; ties in list order), at most `limit`. */
export function searchBuiltin(query: string, foods: readonly BuiltinFood[], limit = 15): BuiltinFood[] {
  const q = norm(query);
  if (q.length < 2) return [];
  const words = q.split(" ");
  // Ties keep the list's order, which puts everyday dishes first (plain dal before dal makhani).
  return foods
    .map((f, i) => ({ f, i, s: Math.max(score(f.name, q, words) + 1, ...f.aliases.map((a) => score(a, q, words))) }))
    .filter((x) => x.s > 1)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, limit)
    .map((x) => x.f);
}

export function builtinToItem(f: BuiltinFood): FoodItem {
  const { kcal, protein, carbs, fat, fiber, sugar, sodiumMg } = f.per100g;
  return {
    source: "builtin",
    sourceId: f.slug,
    name: f.name,
    brand: null,
    kind: "generic",
    note: "approx.",
    per100g: { kcal, protein, carbs, fat },
    extra100g: { fiber: fiber ?? null, sugar: sugar ?? null, sodiumMg: sodiumMg ?? null },
    servings: f.servings.map((s) => ({ label: s.label, grams: s.grams })),
  };
}
