import { round1 } from "./sanity";
import type { FoodItem } from "./types";

export interface CustomFoodRow {
  id: string;
  name: string;
  serving_label: string;
  grams_per_serving: number | null;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

/** A "My foods" entry as a FoodItem. Without a gram weight, the serving carries its own nutrition. */
export function customFoodToItem(row: CustomFoodRow): FoodItem {
  const perServing = {
    kcal: Number(row.kcal),
    protein: Number(row.protein_g),
    carbs: Number(row.carbs_g),
    fat: Number(row.fat_g),
  };
  const grams = row.grams_per_serving === null ? null : Number(row.grams_per_serving);
  const per100g =
    grams && grams > 0
      ? {
          kcal: round1((perServing.kcal / grams) * 100),
          protein: round1((perServing.protein / grams) * 100),
          carbs: round1((perServing.carbs / grams) * 100),
          fat: round1((perServing.fat / grams) * 100),
        }
      : null;
  return {
    source: "custom",
    sourceId: row.id,
    name: row.name,
    brand: null,
    kind: "generic",
    note: null,
    per100g,
    servings: [
      grams ? { label: `${row.serving_label} (${round1(grams)} g)`, grams } : { label: row.serving_label, grams: null, nutrition: perServing },
    ],
  };
}

/** Escapes LIKE wildcards so a search for "50%" doesn't match everything. */
export function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/** Database numerics can arrive as strings; the UI wants numbers. */
export function customFoodNumbers(f: {
  id: string;
  name: string;
  serving_label: string;
  grams_per_serving: number | string | null;
  kcal: number | string;
  protein_g: number | string;
  carbs_g: number | string;
  fat_g: number | string;
}): CustomFoodRow {
  return {
    id: f.id,
    name: f.name,
    serving_label: f.serving_label,
    grams_per_serving: f.grams_per_serving === null ? null : Number(f.grams_per_serving),
    kcal: Number(f.kcal),
    protein_g: Number(f.protein_g),
    carbs_g: Number(f.carbs_g),
    fat_g: Number(f.fat_g),
  };
}
