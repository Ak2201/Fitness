import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "@/types/database";
import { mealItemsSchema, summarise, type MealItem } from "./meals";
import { recentFoods, type RecentFood } from "./recent";

type Client = SupabaseClient<Database>;

export async function getLogsForDate(supabase: Client, date: string): Promise<Tables<"food_logs">[]> {
  const { data, error } = await supabase.from("food_logs").select("*").eq("logged_on", date).order("created_at");
  if (error) throw new Error(`getLogsForDate failed (${error.code})`);
  return data ?? [];
}

export async function getRecentFoods(supabase: Client): Promise<RecentFood[]> {
  const { data, error } = await supabase
    .from("food_logs")
    .select("source, source_id, name, brand, unit, grams_per_unit, unit_kcal, unit_protein, unit_carbs, unit_fat, quantity")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw new Error(`getRecentFoods failed (${error.code})`);
  return recentFoods(data ?? []);
}

export async function getCustomFoods(supabase: Client): Promise<Tables<"custom_foods">[]> {
  const { data, error } = await supabase.from("custom_foods").select("*").order("name");
  if (error) throw new Error(`getCustomFoods failed (${error.code})`);
  return data ?? [];
}

export interface SavedMealView {
  id: string;
  name: string;
  items: MealItem[];
  summary: ReturnType<typeof summarise>;
}

/** Saved meals, most recently used first. Rows whose items fail validation are skipped. */
export async function getSavedMeals(supabase: Client): Promise<SavedMealView[]> {
  const { data, error } = await supabase
    .from("saved_meals")
    .select("id, name, items, last_used_at, created_at")
    .order("last_used_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(`getSavedMeals failed (${error.code})`);
  return (data ?? []).flatMap((m) => {
    const items = mealItemsSchema.safeParse(m.items);
    return items.success ? [{ id: m.id, name: m.name, items: items.data, summary: summarise(items.data) }] : [];
  });
}
