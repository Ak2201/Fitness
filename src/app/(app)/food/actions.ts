"use server";

import { requireUser } from "@/lib/auth/session";
import { customFoodToItem, type CustomFoodRow } from "@/lib/food/custom";
import { itemFromLog, mealItemsSchema, rowsFromItems } from "@/lib/food/meals";
import { totalsFor, unitOptions } from "@/lib/food/nutrition";
import { sourceUrl } from "@/lib/food/urls";
import type { Macros, Nutrients } from "@/lib/food/types";
import { builtinToItem } from "@/lib/food/builtin";
import { BUILTIN_BY_SLUG } from "@/lib/food/builtinData";
import type { Meal } from "@/lib/food/nutrition";
import { getUserToday } from "@/lib/time/server";
import {
  customFoodSchema,
  deleteEntrySchema,
  makeCopyFoodSchema,
  makeLogSavedMealSchema,
  makeSaveMealSchema,
  savedMealIdSchema,
  makeLogFoodSchema,
  makeQuickAddSchema,
  makeWaterSchema,
  makeWaterUndoSchema,
  updateQuantitySchema,
  waterGoalSchema,
} from "@/lib/validation/food";
import type { Database } from "@/types/database";

type LogInsert = Database["public"]["Tables"]["food_logs"]["Insert"];

export type ActionResult = { ok: true; count?: number } | { ok: false; error: string; fieldErrors?: Record<string, string> };

function invalid(issues: { path: PropertyKey[]; message: string }[]): ActionResult {
  const fieldErrors: Record<string, string> = {};
  for (const i of issues) fieldErrors[String(i.path[0] ?? "form")] ??= i.message;
  return { ok: false, error: "Please check the highlighted fields.", fieldErrors };
}

function failed(step: string, code: string | undefined): ActionResult {
  // Only the step and DB error code are logged, never what was eaten.
  console.error(`[food] ${step} failed`, code ?? "unknown");
  return { ok: false, error: "Couldn't save that. Please try again." };
}

const totalsColumns = (perUnit: Macros, quantity: number) => {
  const t = totalsFor(perUnit, quantity);
  return { calories: t.kcal, protein_g: t.protein, carbs_g: t.carbs, fat_g: t.fat };
};

/**
 * Logs a food. The server multiplies per-unit nutrition × quantity itself; for "My foods" it
 * re-reads the food from the database instead of trusting the browser's numbers.
 */
export async function logFood(input: unknown): Promise<ActionResult> {
  const { supabase, userId } = await requireUser();
  const parsed = makeLogFoodSchema(await getUserToday()).safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const v = parsed.data;

  let perUnit: Macros = v.unit.perUnit;
  let extra: Nutrients | null = v.unit.extraPerUnit ?? null;
  let gramsPerUnit = v.unit.gramsPerUnit;
  let name = v.name;

  if (v.source === "builtin") {
    // Built-in foods: every number comes from the app's own list, never from the request.
    const food = BUILTIN_BY_SLUG.get(v.sourceId);
    const option = food && unitOptions(builtinToItem(food)).find((o) => o.label === v.unit.label);
    if (!food || !option) return { ok: false, error: "That food or serving isn't in the list any more." };
    perUnit = option.perUnit;
    extra = option.extraPerUnit ?? null;
    gramsPerUnit = option.gramsPerUnit;
    name = food.name;
  }

  if (v.source === "custom") {
    const { data: row } = await supabase.from("custom_foods").select("*").eq("id", v.sourceId).maybeSingle();
    if (!row) return { ok: false, error: "That food is no longer in My foods." };
    const option = unitOptions(customFoodToItem(row as CustomFoodRow)).find((o) => o.label === v.unit.label);
    if (!option) return { ok: false, error: "That serving size isn't available any more." };
    perUnit = option.perUnit;
    extra = null;
    gramsPerUnit = option.gramsPerUnit;
    name = row.name;
  }

  const row: LogInsert = {
    user_id: userId,
    logged_on: v.date,
    meal: v.meal,
    name,
    brand: v.brand,
    note: v.note,
    source: v.source,
    source_id: v.sourceId,
    source_url: sourceUrl(v.source, v.sourceId),
    quantity: v.quantity,
    unit: v.unit.label,
    grams_per_unit: gramsPerUnit,
    unit_kcal: perUnit.kcal,
    unit_protein: perUnit.protein,
    unit_carbs: perUnit.carbs,
    unit_fat: perUnit.fat,
    unit_fiber_g: extra?.fiber ?? null,
    unit_sugar_g: extra?.sugar ?? null,
    unit_sodium_mg: extra?.sodiumMg ?? null,
    ...totalsColumns(perUnit, v.quantity),
  };
  const { error } = await supabase.from("food_logs").insert(row);
  return error ? failed("logFood", error.code) : { ok: true };
}

export async function quickAdd(input: unknown): Promise<ActionResult> {
  const { supabase, userId } = await requireUser();
  const parsed = makeQuickAddSchema(await getUserToday()).safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const v = parsed.data;
  const perUnit = { kcal: v.kcal, protein: v.protein ?? 0, carbs: v.carbs ?? 0, fat: v.fat ?? 0 };

  const { error } = await supabase.from("food_logs").insert({
    user_id: userId,
    logged_on: v.date,
    meal: v.meal,
    name: v.name,
    source: "quick_add",
    source_id: null,
    quantity: 1,
    unit: "serving",
    grams_per_unit: null,
    unit_kcal: perUnit.kcal,
    unit_protein: perUnit.protein,
    unit_carbs: perUnit.carbs,
    unit_fat: perUnit.fat,
    ...totalsColumns(perUnit, 1),
  });
  return error ? failed("quickAdd", error.code) : { ok: true };
}

/** Changes the amount; totals are recalculated from the nutrition stored when it was logged. */
export async function updateEntryQuantity(input: unknown): Promise<ActionResult> {
  const { supabase } = await requireUser();
  const parsed = updateQuantitySchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);

  const { data: row } = await supabase
    .from("food_logs")
    .select("unit_kcal, unit_protein, unit_carbs, unit_fat")
    .eq("id", parsed.data.id)
    .maybeSingle();
  if (!row) return { ok: false, error: "That entry no longer exists." };

  const perUnit = {
    kcal: Number(row.unit_kcal),
    protein: Number(row.unit_protein),
    carbs: Number(row.unit_carbs),
    fat: Number(row.unit_fat),
  };
  if (perUnit.kcal * parsed.data.quantity > 10000) {
    return { ok: false, error: "That's more than 10,000 kcal in one entry.", fieldErrors: { quantity: "Too much" } };
  }
  const { error } = await supabase
    .from("food_logs")
    .update({ quantity: parsed.data.quantity, ...totalsColumns(perUnit, parsed.data.quantity), ...(parsed.data.meal ? { meal: parsed.data.meal } : {}) })
    .eq("id", parsed.data.id);
  return error ? failed("updateEntryQuantity", error.code) : { ok: true };
}

export async function addWater(input: unknown): Promise<ActionResult> {
  const { supabase, userId } = await requireUser();
  const parsed = makeWaterSchema(await getUserToday()).safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { error } = await supabase.from("water_logs").insert({ user_id: userId, logged_on: parsed.data.date, ml: parsed.data.ml });
  return error ? failed("addWater", error.code) : { ok: true };
}

/** Removes the most recent water entry for the day (the "untick a glass" tap). */
export async function undoWater(input: unknown): Promise<ActionResult> {
  const { supabase } = await requireUser();
  const parsed = makeWaterUndoSchema(await getUserToday()).safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { data: last } = await supabase
    .from("water_logs")
    .select("id")
    .eq("logged_on", parsed.data.date)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!last) return { ok: true };
  const { error } = await supabase.from("water_logs").delete().eq("id", last.id);
  return error ? failed("undoWater", error.code) : { ok: true };
}

export async function setWaterGoal(input: unknown): Promise<ActionResult> {
  const { supabase, userId } = await requireUser();
  const parsed = waterGoalSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { error } = await supabase.from("profiles").update({ water_goal_ml: parsed.data.ml }).eq("id", userId);
  return error ? failed("setWaterGoal", error.code) : { ok: true };
}

export async function deleteEntry(input: unknown): Promise<ActionResult> {
  const { supabase } = await requireUser();
  const parsed = deleteEntrySchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { error } = await supabase.from("food_logs").delete().eq("id", parsed.data.id);
  return error ? failed("deleteEntry", error.code) : { ok: true };
}

export async function createCustomFood(input: unknown): Promise<ActionResult & { id?: string }> {
  const { supabase, userId } = await requireUser();
  const parsed = customFoodSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const v = parsed.data;

  const { data, error } = await supabase
    .from("custom_foods")
    .insert({
      user_id: userId,
      name: v.name,
      serving_label: v.servingLabel,
      grams_per_serving: v.gramsPerServing,
      kcal: v.kcal,
      protein_g: v.protein,
      carbs_g: v.carbs,
      fat_g: v.fat,
    })
    .select("id")
    .single();
  if (error?.code === "23505") {
    return { ok: false, error: "You already have a food with that name.", fieldErrors: { name: "Already in My foods" } };
  }
  if (error || !data) return failed("createCustomFood", error?.code);
  return { ok: true, id: data.id };
}

export async function deleteCustomFood(input: unknown): Promise<ActionResult> {
  const { supabase } = await requireUser();
  const parsed = deleteEntrySchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { error } = await supabase.from("custom_foods").delete().eq("id", parsed.data.id);
  return error ? failed("deleteCustomFood", error.code) : { ok: true };
}

const LOG_COLUMNS = "name, brand, note, source, source_id, quantity, unit, grams_per_unit, unit_kcal, unit_protein, unit_carbs, unit_fat, meal";

/** Saves what's logged in one meal as a reusable meal. The items come from the database, not the browser. */
export async function saveMealFromLog(input: unknown): Promise<ActionResult> {
  const { supabase, userId } = await requireUser();
  const parsed = makeSaveMealSchema(await getUserToday()).safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { date, meal, name } = parsed.data;

  const { data: logs, error: readError } = await supabase.from("food_logs").select(LOG_COLUMNS).eq("logged_on", date).eq("meal", meal).order("created_at");
  if (readError) return failed("saveMealFromLog.read", readError.code);
  if (!logs?.length) return { ok: false, error: "There's nothing logged in that meal to save." };
  if (logs.length > 40) return { ok: false, error: "A saved meal can have up to 40 items." };

  const { error } = await supabase.from("saved_meals").insert({ user_id: userId, name, items: logs.map(itemFromLog) });
  if (error?.code === "23505") return { ok: false, error: `You already have a meal called "${name}".`, fieldErrors: { name: "Name already used" } };
  return error ? failed("saveMealFromLog", error.code) : { ok: true, count: logs.length };
}

/** Logs every item of a saved meal; totals are recomputed here from the stored per-unit nutrition. */
export async function logSavedMeal(input: unknown): Promise<ActionResult> {
  const { supabase, userId } = await requireUser();
  const parsed = makeLogSavedMealSchema(await getUserToday()).safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { id, date, meal } = parsed.data;

  const { data: saved } = await supabase.from("saved_meals").select("items").eq("id", id).maybeSingle();
  if (!saved) return { ok: false, error: "That meal no longer exists." };
  const items = mealItemsSchema.safeParse(saved.items);
  if (!items.success) return failed("logSavedMeal.items", "invalid_items");

  let rows;
  try {
    rows = rowsFromItems(items.data, { userId, date, meal });
  } catch {
    return { ok: false, error: "One of the items is over 10,000 kcal. Check the saved meal." };
  }
  const { error } = await supabase.from("food_logs").insert(rows);
  if (error) return failed("logSavedMeal", error.code);
  await supabase.from("saved_meals").update({ last_used_at: new Date().toISOString() }).eq("id", id);
  return { ok: true, count: rows.length };
}

export async function deleteSavedMeal(input: unknown): Promise<ActionResult> {
  const { supabase } = await requireUser();
  const parsed = savedMealIdSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { error } = await supabase.from("saved_meals").delete().eq("id", parsed.data.id);
  return error ? failed("deleteSavedMeal", error.code) : { ok: true };
}

/** Copies a day (or one meal of it) to another day: same foods and amounts, totals recomputed. */
export async function copyFood(input: unknown): Promise<ActionResult> {
  const { supabase, userId } = await requireUser();
  const parsed = makeCopyFoodSchema(await getUserToday()).safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { fromDate, toDate, meal } = parsed.data;

  let query = supabase.from("food_logs").select(LOG_COLUMNS).eq("logged_on", fromDate).order("created_at").limit(101);
  if (meal) query = query.eq("meal", meal);
  const { data: logs, error: readError } = await query;
  if (readError) return failed("copyFood.read", readError.code);
  if (!logs?.length) return { ok: false, error: "There's nothing to copy from that day." };
  if (logs.length > 100) return { ok: false, error: "That's more than 100 items; copy one meal at a time." };

  let rows;
  try {
    rows = logs.flatMap((l) => rowsFromItems([itemFromLog(l)], { userId, date: toDate, meal: l.meal as Meal }));
  } catch {
    return { ok: false, error: "One of the items is over 10,000 kcal." };
  }
  const { error } = await supabase.from("food_logs").insert(rows);
  return error ? failed("copyFood", error.code) : { ok: true, count: rows.length };
}
