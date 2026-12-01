"use server";

import { requireUser } from "@/lib/auth/session";
import { itemFromLog, mealItemsSchema, rowsFromItems, type MealItem } from "@/lib/food/meals";
import type { Meal } from "@/lib/food/nutrition";
import { recipeItemsSchema, recipeLogRow } from "@/lib/food/recipes";
import { logFailure } from "@/lib/log";
import { getUserToday } from "@/lib/time/server";
import { makeLogPlanSchema } from "@/lib/validation/food";
import type { Database } from "@/types/database";

type LogInsert = Database["public"]["Tables"]["food_logs"]["Insert"];
const LOG_COLUMNS = "name, brand, note, source, source_id, quantity, unit, grams_per_unit, unit_kcal, unit_protein, unit_carbs, unit_fat";
const scaled = (items: MealItem[], portion: number) => items.map((i) => ({ ...i, quantity: Math.round(i.quantity * portion * 100) / 100 }));

/** Logs a whole meal plan. Every pick is re-read from the database and its totals recomputed here. */
export async function logMealPlan(input: unknown): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
  const parsed = makeLogPlanSchema(await getUserToday()).safeParse(input);
  if (!parsed.success) return { ok: false, error: "That plan couldn't be logged. Try again." };
  const { supabase, userId } = await requireUser();
  const { date, picks } = parsed.data;
  if (new Set(picks.map((p) => p.slot)).size !== picks.length) return { ok: false, error: "One pick per meal." };

  const rows: LogInsert[] = [];
  try {
    for (const p of picks) {
      const to = { userId, date, meal: p.slot as Meal };
      if (p.kind === "past_meal") {
        const [day, meal] = p.ref.split("|");
        const { data } = await supabase.from("food_logs").select(LOG_COLUMNS).eq("logged_on", day).eq("meal", meal).order("created_at");
        if (!data?.length) return { ok: false, error: "One of those meals is no longer in your log. Shuffle for a new plan." };
        rows.push(...rowsFromItems(scaled(data.map(itemFromLog), p.portion), to));
      } else if (p.kind === "saved_meal") {
        const { data } = await supabase.from("saved_meals").select("items").eq("id", p.ref).maybeSingle();
        const items = mealItemsSchema.safeParse(data?.items);
        if (!items.success) return { ok: false, error: "One of those saved meals no longer exists. Shuffle for a new plan." };
        rows.push(...rowsFromItems(scaled(items.data, p.portion), to));
      } else {
        const { data } = await supabase.from("recipes").select("id, name, servings, ingredients").eq("id", p.ref).maybeSingle();
        const items = recipeItemsSchema.safeParse(data?.ingredients);
        if (!data || !items.success) return { ok: false, error: "One of those recipes no longer exists. Shuffle for a new plan." };
        rows.push(recipeLogRow({ id: data.id, name: data.name, servings: Number(data.servings), ingredients: items.data }, { ...to, servings: p.portion }));
      }
    }
  } catch {
    return { ok: false, error: "An entry would be over 10,000 kcal." };
  }

  const { error } = await supabase.from("food_logs").insert(rows);
  if (error) {
    logFailure("plan", "log", error);
    return { ok: false, error: "Couldn't log the plan. Please try again." };
  }
  return { ok: true, count: rows.length };
}
