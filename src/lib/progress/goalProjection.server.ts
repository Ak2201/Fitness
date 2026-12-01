import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { dayBalance, lastNDays } from "@/lib/activity/balance";
import { getBalanceInputs } from "@/lib/activity/queries";
import { addDays, type Goal } from "@/lib/nutrition";
import { getProgramForPlan } from "@/lib/training/queries";
import { getUpcoming } from "@/lib/workouts/upcoming";
import type { Database, Tables } from "@/types/database";
import { projectGoalDate, type GoalProjection } from "./goalDate";
import { rollingAverage } from "./weight";

type Client = SupabaseClient<Database>;

export interface GoalView {
  projection: GoalProjection;
  originalTargetDate: string | null;
  history: { projected_on: string; target_date: string | null }[];
}

const isGoal = (g: string): g is Goal => g === "lose" || g === "maintain" || g === "gain";

/**
 * Re-projects the goal date from the last 14 days of food and activity, weigh-ins, and missed gym
 * sessions, and records today's projection (one row per plan per day) so changes can be shown later.
 */
export async function getGoalView(supabase: Client, plan: Tables<"plans">, today: string): Promise<GoalView | null> {
  if (!isGoal(plan.goal) || plan.goal === "maintain" || plan.target_weight_kg === null) return null;

  const [{ data: metrics }, loaded] = await Promise.all([
    supabase.from("body_metrics").select("measured_on, weight_kg").gte("measured_on", addDays(today, -60)).order("measured_on"),
    getProgramForPlan(supabase, plan.id),
  ]);
  const weighIns = (metrics ?? []).map((m) => ({ date: m.measured_on, weightKg: Number(m.weight_kg) }));
  const current = rollingAverage(weighIns).at(-1)?.avgKg ?? Number(plan.start_weight_kg);
  const energy = { bmr: plan.bmr, tdee: plan.tdee, calorieTarget: plan.calorie_target, weightKg: current };
  const [inputs, upcoming] = await Promise.all([
    getBalanceInputs(supabase, lastNDays(today, 14)),
    loaded ? getUpcoming(supabase, loaded, today, 1) : Promise.resolve(null),
  ]);
  const recentDays = inputs.map((d) => {
    const b = dayBalance(d, energy);
    return { date: b.date, intake: b.intake, burned: b.burned };
  });

  const projection = projectGoalDate({
    goal: plan.goal,
    currentWeightKg: current,
    targetWeightKg: Number(plan.target_weight_kg),
    plannedRateKg: Number(plan.weekly_rate_kg ?? 0) || 0.25,
    calorieTarget: plan.calorie_target,
    tdee: plan.tdee,
    originalTargetDate: plan.target_date,
    today,
    recentDays,
    missedSessions: upcoming?.behind ?? 0,
    weighIns,
  });
  if (!projection) return null;

  // Idempotent: one row per plan per day; failures only cost the history line.
  const saved = await supabase.from("goal_projections").upsert(
    {
      plan_id: plan.id,
      projected_on: today,
      target_date: projection.targetDate,
      rate_kg_per_week: Math.max(-99, Math.min(99, projection.rateKgPerWeek)),
      basis: projection.basis,
      reasons: projection.reasons as never,
    },
    { onConflict: "plan_id,projected_on" },
  );
  if (saved.error) console.error("[goal] save failed", saved.error.code ?? "unknown");

  const { data: history } = await supabase
    .from("goal_projections")
    .select("projected_on, target_date")
    .eq("plan_id", plan.id)
    .order("projected_on", { ascending: false })
    .limit(30);
  return { projection, originalTargetDate: plan.target_date, history: history ?? [] };
}
