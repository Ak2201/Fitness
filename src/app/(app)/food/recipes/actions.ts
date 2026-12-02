"use server";

import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { builtinToItem } from "@/lib/food/builtin";
import { BUILTIN_BY_SLUG } from "@/lib/food/builtinData";
import { customFoodToItem, type CustomFoodRow } from "@/lib/food/custom";
import type { MealItem } from "@/lib/food/meals";
import { unitOptions } from "@/lib/food/nutrition";
import { recipeItemsSchema, recipeLogRow } from "@/lib/food/recipes";
import { logFailure } from "@/lib/log";
import { getUserToday } from "@/lib/time/server";
import { makeLogRecipeSchema, recipeSchema } from "@/lib/validation/recipes";

export type ActionResult = { ok: true; id?: string } | { ok: false; error: string; fieldErrors?: Record<string, string> };

/**
 * Saves a recipe. Ingredients from My foods are re-read from the database (the browser's numbers are
 * ignored); searched foods pass the same plausibility checks as logging. Nutrition is never stored as
 * totals: it's recomputed from the ingredients whenever it's shown or logged.
 */
export async function saveRecipe(input: unknown): Promise<ActionResult> {
  const parsed = recipeSchema.safeParse(input);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return { ok: false, error: first?.path[0] === "ingredients" && first.path.length > 1 ? "One ingredient's nutrition doesn't look right. Remove it and add it again." : (first?.message ?? "Check the recipe.") };
  }
  const { supabase, userId } = await requireUser();
  const v = parsed.data;

  const customIds = [...new Set(v.ingredients.filter((i) => i.source === "custom").map((i) => i.sourceId))];
  const custom = new Map<string, CustomFoodRow>();
  if (customIds.length) {
    const { data } = await supabase.from("custom_foods").select("*").in("id", customIds);
    for (const row of data ?? []) custom.set(row.id, row as CustomFoodRow);
  }

  const items: MealItem[] = [];
  for (const i of v.ingredients) {
    if (i.source === "custom") {
      const row = custom.get(i.sourceId);
      const option = row && unitOptions(customFoodToItem(row)).find((o) => o.label === i.unit.label);
      if (!row || !option) return { ok: false, error: `"${i.name}" is no longer in My foods (or its serving changed). Remove it and add it again.` };
      items.push({ name: row.name, brand: null, note: null, source: "custom", sourceId: row.id, quantity: i.quantity, unit: option.label, gramsPerUnit: option.gramsPerUnit, perUnit: option.perUnit });
    } else if (i.source === "builtin") {
      // Built-in foods: numbers come from the app's own list, never from the request.
      const food = BUILTIN_BY_SLUG.get(i.sourceId);
      const option = food && unitOptions(builtinToItem(food)).find((o) => o.label === i.unit.label);
      if (!food || !option) return { ok: false, error: `"${i.name}" or its serving isn't in the list any more. Remove it and add it again.` };
      items.push({ name: food.name, brand: null, note: null, source: "builtin", sourceId: food.slug, quantity: i.quantity, unit: option.label, gramsPerUnit: option.gramsPerUnit, perUnit: option.perUnit });
    } else {
      items.push({ name: i.name, brand: i.brand, note: i.note, source: i.source, sourceId: i.sourceId, quantity: i.quantity, unit: i.unit.label, gramsPerUnit: i.unit.gramsPerUnit, perUnit: i.unit.perUnit });
    }
  }

  const row = { user_id: userId, name: v.name, servings: v.servings, notes: v.notes, ingredients: items };
  const { data, error } = v.id
    ? await supabase.from("recipes").update(row).eq("id", v.id).select("id").maybeSingle()
    : await supabase.from("recipes").insert(row).select("id").single();
  if (error?.code === "23505") return { ok: false, error: `You already have a recipe called "${v.name}".`, fieldErrors: { name: "Name already used" } };
  if (error || !data) {
    logFailure("recipes", "save", error);
    return { ok: false, error: "Couldn't save the recipe. Please try again." };
  }
  return { ok: true, id: data.id };
}

export async function deleteRecipe(input: unknown): Promise<ActionResult> {
  const parsed = z.object({ id: z.uuid() }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Unknown recipe." };
  const { supabase } = await requireUser();
  const { error } = await supabase.from("recipes").delete().eq("id", parsed.data.id);
  if (error) {
    logFailure("recipes", "delete", error);
    return { ok: false, error: "Couldn't delete it. Please try again." };
  }
  return { ok: true };
}

/** Logs servings of a recipe with its per-serving nutrition as it is now (later edits don't change the log). */
export async function logRecipe(input: unknown): Promise<ActionResult> {
  const parsed = makeLogRecipeSchema(await getUserToday()).safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the amount." };
  const { supabase, userId } = await requireUser();
  const v = parsed.data;
  const { data: recipe } = await supabase.from("recipes").select("id, name, servings, ingredients").eq("id", v.id).maybeSingle();
  if (!recipe) return { ok: false, error: "That recipe no longer exists." };
  const ingredients = recipeItemsSchema.safeParse(recipe.ingredients);
  if (!ingredients.success) {
    logFailure("recipes", "log.items");
    return { ok: false, error: "This recipe's ingredients look damaged. Open it and save it again." };
  }
  let row;
  try {
    row = recipeLogRow({ id: recipe.id, name: recipe.name, servings: Number(recipe.servings), ingredients: ingredients.data }, { userId, date: v.date, meal: v.meal, servings: v.servings });
  } catch {
    return { ok: false, error: "That's more than 10,000 kcal in one entry." };
  }
  const { error } = await supabase.from("food_logs").insert(row);
  if (error) {
    logFailure("recipes", "log", error);
    return { ok: false, error: "Couldn't log it. Please try again." };
  }
  return { ok: true };
}
