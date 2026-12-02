import { z } from "zod";
import type { Database } from "@/types/database";
import { sumMacros, totalsFor, type Meal } from "./nutrition";
import type { Macros } from "./types";
import { sourceUrl } from "./urls";

/**
 * Saved meals and copying: both reuse what was logged. Items keep the per-unit nutrition snapshot
 * and the amount; totals are always recomputed by the server when the items are logged again.
 */
type LogInsert = Database["public"]["Tables"]["food_logs"]["Insert"];
const SOURCES = ["usda", "off", "custom", "quick_add", "recipe", "builtin"] as const;
const MAX_ENTRY_KCAL = 10000;

/** The columns of a food_logs row that describe the food (numerics may arrive as strings). */
export interface LogSnapshot {
  name: string;
  brand: string | null;
  note: string | null;
  source: string;
  source_id: string | null;
  quantity: number | string;
  unit: string;
  grams_per_unit: number | string | null;
  unit_kcal: number | string;
  unit_protein: number | string;
  unit_carbs: number | string;
  unit_fat: number | string;
}

const nonNeg = (max: number) => z.number().min(0).max(max);
export const mealItemSchema = z.object({
  name: z.string().min(1).max(120),
  brand: z.string().max(120).nullable(),
  note: z.string().max(40).nullable(),
  source: z.enum(SOURCES),
  sourceId: z.string().min(1).max(64).nullable(),
  quantity: z.number().positive().max(5000),
  unit: z.string().min(1).max(60),
  gramsPerUnit: z.number().positive().max(5000).nullable(),
  perUnit: z.object({ kcal: nonNeg(10000), protein: nonNeg(1000), carbs: nonNeg(1000), fat: nonNeg(1000) }),
});
export const mealItemsSchema = z.array(mealItemSchema).min(1).max(40);
export type MealItem = z.infer<typeof mealItemSchema>;

export function itemFromLog(row: LogSnapshot): MealItem {
  return {
    name: row.name,
    brand: row.brand,
    note: row.note,
    source: row.source as MealItem["source"],
    sourceId: row.source === "quick_add" ? null : row.source_id,
    quantity: Number(row.quantity),
    unit: row.unit,
    gramsPerUnit: row.grams_per_unit === null ? null : Number(row.grams_per_unit),
    perUnit: { kcal: Number(row.unit_kcal), protein: Number(row.unit_protein), carbs: Number(row.unit_carbs), fat: Number(row.unit_fat) },
  };
}

const totalsOf = (i: MealItem): Macros => totalsFor(i.perUnit, i.quantity);

export function rowsFromItems(items: readonly MealItem[], to: { userId: string; date: string; meal: Meal }): LogInsert[] {
  return items.map((i) => {
    const t = totalsOf(i);
    if (t.kcal > MAX_ENTRY_KCAL) throw new Error("An entry is over 10,000 kcal");
    return {
      user_id: to.userId,
      logged_on: to.date,
      meal: to.meal,
      name: i.name,
      brand: i.brand,
      note: i.note,
      source: i.source,
      source_id: i.source === "quick_add" ? null : i.sourceId,
      source_url: i.source === "quick_add" || i.source === "recipe" || i.sourceId === null ? null : sourceUrl(i.source, i.sourceId),
      quantity: i.quantity,
      unit: i.unit,
      grams_per_unit: i.gramsPerUnit,
      unit_kcal: i.perUnit.kcal,
      unit_protein: i.perUnit.protein,
      unit_carbs: i.perUnit.carbs,
      unit_fat: i.perUnit.fat,
      calories: t.kcal,
      protein_g: t.protein,
      carbs_g: t.carbs,
      fat_g: t.fat,
    };
  });
}

export function summarise(items: readonly MealItem[]): { count: number } & Macros {
  return { count: items.length, ...sumMacros(items.map(totalsOf)) };
}
