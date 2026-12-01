import type { Database } from "@/types/database";
import { z } from "zod";
import { mealItemSchema, type MealItem } from "./meals";
import { sumMacros, totalsFor, type Meal } from "./nutrition";
import type { Macros } from "./types";

/** Recipes: nutrition is the sum of the ingredients' snapshots, divided by servings. Always computed here. */
/** Stored recipe ingredients (validated whenever a recipe is read back). */
export const recipeItemsSchema = z.array(mealItemSchema).min(1).max(60);

type LogInsert = Database["public"]["Tables"]["food_logs"]["Insert"];

const round1 = (n: number) => Math.round(n * 10) / 10;

export function recipeNutrition(ingredients: readonly MealItem[], servings: number): { total: Macros; perServing: Macros; gramsPerServing: number | null } {
  const total = sumMacros(ingredients.map((i) => totalsFor(i.perUnit, i.quantity)));
  const perServing = { kcal: round1(total.kcal / servings), protein: round1(total.protein / servings), carbs: round1(total.carbs / servings), fat: round1(total.fat / servings) };
  const allWeighed = ingredients.every((i) => i.gramsPerUnit !== null);
  const grams = allWeighed ? ingredients.reduce((t, i) => t + i.gramsPerUnit! * i.quantity, 0) : null;
  return { total, perServing, gramsPerServing: grams === null ? null : round1(grams / servings) };
}

export function recipeLogRow(
  recipe: { id: string; name: string; servings: number; ingredients: readonly MealItem[] },
  to: { userId: string; date: string; meal: Meal; servings: number },
): LogInsert {
  const n = recipeNutrition(recipe.ingredients, recipe.servings);
  const t = totalsFor(n.perServing, to.servings);
  if (t.kcal > 10000) throw new Error("Over 10,000 kcal in one entry");
  return {
    user_id: to.userId,
    logged_on: to.date,
    meal: to.meal,
    name: recipe.name.slice(0, 120),
    brand: null,
    note: null,
    source: "recipe",
    source_id: recipe.id,
    source_url: null,
    quantity: to.servings,
    unit: "serving",
    grams_per_unit: n.gramsPerServing,
    unit_kcal: n.perServing.kcal,
    unit_protein: n.perServing.protein,
    unit_carbs: n.perServing.carbs,
    unit_fat: n.perServing.fat,
    calories: t.kcal,
    protein_g: t.protein,
    carbs_g: t.carbs,
    fat_g: t.fat,
  };
}
