import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { targetForDate } from "@/lib/food/nutrition";
import { DEFAULT_WATER_GOAL_ML } from "@/lib/food/water";
import { getLatestPlan, getTrainingSchedule } from "@/lib/plans/queries";
import { getLiftingDays } from "@/lib/training/queries";
import type { Database } from "@/types/database";
import { dailyScore, DEFAULT_STEP_GOAL, isGymDay, type DailyScore, type DailyScoreInput } from "./dailyScore";

type Client = SupabaseClient<Database>;

/** Loads one day's rows (RLS keeps them to the signed-in user) and scores the day. */
export async function getDailyScore(supabase: Client, userId: string, date: string): Promise<DailyScore> {
  const [plan, schedule, food, water, profile, energy, workouts] = await Promise.all([
    getLatestPlan(supabase, userId),
    getTrainingSchedule(supabase),
    supabase.from("food_logs").select("calories, protein_g").eq("logged_on", date),
    supabase.from("water_logs").select("ml").eq("logged_on", date),
    supabase.from("profiles").select("water_goal_ml").eq("id", userId).maybeSingle(),
    supabase.from("daily_energy").select("steps").eq("logged_on", date),
    supabase.from("workout_logs").select("id", { count: "exact", head: true }).eq("performed_on", date).not("finished_at", "is", null),
  ]);
  const liftingDays = plan ? await getLiftingDays(supabase, plan.id) : null;

  const foodRows = food.data ?? [];
  const target = plan && foodRows.length ? targetForDate(date, plan, liftingDays) : null;
  const eatenKcal = foodRows.reduce((t, f) => t + Number(f.calories), 0);
  const eatenProtein = foodRows.reduce((t, f) => t + Number(f.protein_g), 0);
  const gymDays = schedule?.gymDays ?? liftingDays;
  const waterRows = water.data ?? [];
  // One row per day is expected; take the highest count if a second source ever adds a row.
  const steps = (energy.data ?? []).map((e) => e.steps).filter((s): s is number => s !== null);

  const input: DailyScoreInput = {
    calories: target ? { eaten: eatenKcal, target: target.calories } : null,
    protein: target ? { eatenG: eatenProtein, targetG: target.proteinG } : null,
    training: gymDays ? { gymDay: isGymDay(date, gymDays), workoutsDone: workouts.count ?? 0 } : null,
    water: waterRows.length ? { ml: waterRows.reduce((t, w) => t + w.ml, 0), goalMl: profile.data?.water_goal_ml ?? DEFAULT_WATER_GOAL_ML } : null,
    steps: steps.length ? { steps: Math.max(...steps), goal: DEFAULT_STEP_GOAL } : null,
  };
  return dailyScore(input);
}
