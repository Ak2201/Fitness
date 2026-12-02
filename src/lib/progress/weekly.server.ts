import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { targetForDate } from "@/lib/food/nutrition";
import { addDays } from "@/lib/nutrition";
import { getLatestPlan, getTrainingSchedule } from "@/lib/plans/queries";
import { getLiftingDays } from "@/lib/training/queries";
import { getUnits } from "@/lib/units/queries";
import type { Database } from "@/types/database";
import { weekRange, weeklySummary, type Goal, type WeekSummary } from "./weekly";

type Client = SupabaseClient<Database>;

/** Loads one week's data (RLS keeps it to the signed-in user) and summarises it. Null without a plan. */
export async function getWeekSummary(supabase: Client, userId: string, weekStart: string, today: string): Promise<{ summary: WeekSummary; goal: Goal } | null> {
  const plan = await getLatestPlan(supabase, userId);
  if (!plan) return null;
  const { start, end } = weekRange(weekStart, today);

  const [liftingDays, schedule, food, weights, workouts, energy, waistRows, units] = await Promise.all([
    getLiftingDays(supabase, plan.id),
    getTrainingSchedule(supabase),
    supabase.from("food_logs").select("logged_on, calories, protein_g").gte("logged_on", start).lte("logged_on", end),
    supabase.from("body_metrics").select("measured_on, weight_kg").gte("measured_on", addDays(start, -7)).lte("measured_on", end),
    supabase.from("workout_logs").select("performed_on, name").not("finished_at", "is", null).gte("performed_on", start).lte("performed_on", end).order("performed_on"),
    supabase.from("daily_energy").select("logged_on, active_kcal").gte("logged_on", start).lte("logged_on", end),
    supabase.from("body_measurements").select("measured_on, waist_cm").not("waist_cm", "is", null).lte("measured_on", end).order("measured_on", { ascending: false }).limit(2),
    getUnits(supabase, userId),
  ]);

  const foodByDay: Record<string, { kcal: number; protein: number }> = {};
  for (const f of food.data ?? []) {
    const d = (foodByDay[f.logged_on] ??= { kcal: 0, protein: 0 });
    d.kcal += Number(f.calories);
    d.protein += Number(f.protein_g);
  }
  const activeKcal: Record<string, number> = {};
  for (const e of energy.data ?? []) activeKcal[e.logged_on] = (activeKcal[e.logged_on] ?? 0) + Number(e.active_kcal);
  const [latest, previous] = (waistRows.data ?? []).map((w) => ({ date: w.measured_on, cm: Number(w.waist_cm) }));

  const summary = weeklySummary({
    weekStart,
    today,
    goal: plan.goal as Goal,
    food: foodByDay,
    targetFor: (d) => {
      const t = targetForDate(d, plan, liftingDays);
      return { calories: t.calories, proteinG: t.proteinG };
    },
    weighIns: (weights.data ?? []).map((w) => ({ date: w.measured_on, weightKg: Number(w.weight_kg) })),
    gymDays: schedule?.gymDays ?? liftingDays ?? [],
    workoutsDone: (workouts.data ?? []).map((w) => ({ date: w.performed_on, name: w.name })),
    activeKcal,
    waist: latest && latest.date >= addDays(start, -28) ? { latest, previous: previous ?? null } : null,
    weightUnit: units.weight,
  });
  return { summary, goal: plan.goal as Goal };
}
