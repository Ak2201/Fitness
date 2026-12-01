import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays } from "@/lib/nutrition";
import { getLatestPlan } from "@/lib/plans/queries";
import { getLiftingDays } from "@/lib/training/queries";
import type { Database } from "@/types/database";
import { MEALS, targetForDate, type Meal } from "./nutrition";
import { buildMealPlan, pastMealCandidates, recipeSlots, savedMealSlots, type Candidate, type MealPlan } from "./planner";
import { getRecipes, getSavedMeals } from "./queries";

type Client = SupabaseClient<Database>;

export interface PlanView {
  date: string;
  target: { kcal: number; protein: number };
  logged: { kcal: number; protein: number };
  remaining: { kcal: number; protein: number };
  openSlots: Meal[];
  plan: MealPlan | null;
  candidateCount: number;
  status: "ok" | "no_plan" | "done" | "no_candidates";
}

/** Everything the meal-plan page needs for one day, computed on the server. */
export async function getPlanView(supabase: Client, userId: string, date: string, rank: number): Promise<PlanView> {
  const empty = { kcal: 0, protein: 0 };
  const plan = await getLatestPlan(supabase, userId);
  if (!plan) return { date, target: empty, logged: empty, remaining: empty, openSlots: [], plan: null, candidateCount: 0, status: "no_plan" };

  const [liftingDays, dayLogs, history, saved, recipes] = await Promise.all([
    getLiftingDays(supabase, plan.id),
    supabase.from("food_logs").select("meal, calories, protein_g").eq("logged_on", date),
    supabase
      .from("food_logs")
      .select("logged_on, meal, name, source, source_id, calories, protein_g, carbs_g, fat_g")
      .gte("logged_on", addDays(date, -60))
      .lt("logged_on", date)
      .order("logged_on", { ascending: false })
      .limit(1000),
    getSavedMeals(supabase),
    getRecipes(supabase),
  ]);

  const t = targetForDate(date, plan, liftingDays);
  const target = { kcal: t.calories, protein: t.proteinG };
  const rows = dayLogs.data ?? [];
  const logged = { kcal: Math.round(rows.reduce((s, r) => s + Number(r.calories), 0)), protein: Math.round(rows.reduce((s, r) => s + Number(r.protein_g), 0)) };
  const remaining = { kcal: Math.max(0, target.kcal - logged.kcal), protein: Math.max(0, target.protein - logged.protein) };
  const openSlots = MEALS.filter((m) => !rows.some((r) => r.meal === m));

  const recipeMeals = new Map<string, string[]>();
  for (const r of history.data ?? []) if (r.source === "recipe" && r.source_id) recipeMeals.set(r.source_id, [...(recipeMeals.get(r.source_id) ?? []), r.meal]);

  const candidates: Candidate[] = [
    ...pastMealCandidates(history.data ?? [], 8),
    ...saved.slice(0, 20).map<Candidate>((m) => ({
      key: `saved:${m.id}`,
      kind: "saved_meal",
      ref: m.id,
      name: m.name,
      slots: savedMealSlots(m.name),
      per: { kcal: m.summary.kcal, protein: m.summary.protein, carbs: m.summary.carbs, fat: m.summary.fat },
      portions: [1],
    })),
    ...recipes.slice(0, 30).map<Candidate>((r) => ({
      key: `recipe:${r.id}`,
      kind: "recipe",
      ref: r.id,
      name: r.name,
      slots: recipeSlots(recipeMeals.get(r.id) ?? []),
      per: r.perServing,
      portions: [0.5, 1, 1.5, 2],
    })),
  ];

  if (remaining.kcal < 150 || openSlots.length === 0) return { date, target, logged, remaining, openSlots, plan: null, candidateCount: candidates.length, status: "done" };
  const built = buildMealPlan({ targetKcal: remaining.kcal, targetProtein: remaining.protein, dayTargetKcal: target.kcal, slots: openSlots, candidates, rank });
  return { date, target, logged, remaining, openSlots, plan: built, candidateCount: candidates.length, status: built ? "ok" : "no_candidates" };
}
