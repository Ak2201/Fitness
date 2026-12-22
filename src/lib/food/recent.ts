import { cleanExtra100g, round1 } from "./sanity";
import type { FoodItem, FoodSource, Macros } from "./types";

/** The columns of a food log row that recent foods are rebuilt from. */
export interface LogRowForRecent {
  source: string;
  source_id: string | null;
  name: string;
  brand: string | null;
  unit: string;
  grams_per_unit: number | null;
  unit_kcal: number;
  unit_protein: number;
  unit_carbs: number;
  unit_fat: number;
  quantity: number;
  /** Fibre/sugar (g) and sodium (mg) in one unit, as logged. */
  unit_fiber_g?: number | null;
  unit_sugar_g?: number | null;
  unit_sodium_mg?: number | null;
}

/** Per-100 g value from a per-unit snapshot (undefined when unknown). */
const per100 = (v: number | null | undefined, grams: number) => (v === null || v === undefined ? undefined : (Number(v) / grams) * 100);

export interface RecentFood {
  key: string;
  item: FoodItem;
  lastUnit: string;
  lastQuantity: number;
}

const FOOD_SOURCES: readonly FoodSource[] = ["usda", "off", "custom", "builtin"];

/**
 * Distinct foods from the user's log, most recent first (rows must be newest-first).
 * Uses the nutrition stored at logging time, so it works even if the source is down.
 * Quick-add entries are skipped.
 */
export function recentFoods(rows: readonly LogRowForRecent[], limit = 20): RecentFood[] {
  const seen = new Set<string>();
  const out: RecentFood[] = [];
  for (const r of rows) {
    if (!(FOOD_SOURCES as readonly string[]).includes(r.source)) continue;
    const key = `${r.source}:${r.source_id ?? r.name.trim().toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const perUnit: Macros = {
      kcal: Number(r.unit_kcal),
      protein: Number(r.unit_protein),
      carbs: Number(r.unit_carbs),
      fat: Number(r.unit_fat),
    };
    const grams = r.grams_per_unit === null ? null : Number(r.grams_per_unit);
    const per100g =
      grams && grams > 0
        ? {
            kcal: round1((perUnit.kcal / grams) * 100),
            protein: round1((perUnit.protein / grams) * 100),
            carbs: round1((perUnit.carbs / grams) * 100),
            fat: round1((perUnit.fat / grams) * 100),
          }
        : null;
    const extra100g =
      grams && grams > 0
        ? cleanExtra100g({ fiber: per100(r.unit_fiber_g, grams), sugar: per100(r.unit_sugar_g, grams), sodiumMg: per100(r.unit_sodium_mg, grams) })
        : null;
    const servings = r.unit === "g" ? [] : [{ label: r.unit, grams, nutrition: grams ? undefined : perUnit }];

    out.push({
      key,
      item: {
        source: r.source as FoodSource,
        sourceId: r.source_id ?? key,
        name: r.name,
        brand: r.brand,
        kind: r.brand ? "branded" : "generic",
        note: null,
        per100g,
        extra100g,
        servings,
      },
      lastUnit: r.unit,
      lastQuantity: Number(r.quantity),
    });
    if (out.length >= limit) break;
  }
  return out;
}

/**
 * The foods logged most often (by number of entries), ties broken by most recent. Same rows and
 * rebuilt items as recentFoods, so it also works offline from the stored snapshots.
 */
export function frequentFoods(rows: readonly LogRowForRecent[], limit = 20, minCount = 2): RecentFood[] {
  const counts = new Map<string, number>();
  for (const r of rows) {
    if (!(FOOD_SOURCES as readonly string[]).includes(r.source)) continue;
    const key = `${r.source}:${r.source_id ?? r.name.trim().toLowerCase()}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const latest = recentFoods(rows, Number.MAX_SAFE_INTEGER);
  return latest
    .map((f, order) => ({ f, n: counts.get(f.key) ?? 0, order }))
    .filter((x) => x.n >= minCount)
    .sort((a, b) => b.n - a.n || a.order - b.order)
    .slice(0, limit)
    .map((x) => x.f);
}
