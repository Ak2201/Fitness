import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { dayBalance, lastNDays } from "@/lib/activity/balance";
import { getBalanceInputs } from "@/lib/activity/queries";
import { ageFromDob } from "@/lib/nutrition";
import { linearTrend, rollingAverage } from "@/lib/progress/weight";
import type { Database } from "@/types/database";
import type { CoachData } from "./coachContext";

type Client = SupabaseClient<Database>;

/** Gathers the user's own data for the coach (RLS-scoped; no email or ids). */
export async function gatherCoachData(supabase: Client, userId: string, today: string): Promise<CoachData> {
  const days = lastNDays(today, 14);
  const [{ data: profile }, { data: plan }, { data: weights }, { data: workouts }, { data: foods }, inputs] = await Promise.all([
    supabase.from("profiles").select("display_name, date_of_birth, sex, height_cm, experience_level").eq("id", userId).maybeSingle(),
    supabase.from("plans").select("*").order("version", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("body_metrics").select("measured_on, weight_kg").order("measured_on", { ascending: false }).limit(60),
    supabase.from("workout_logs").select("id, name, performed_on").not("finished_at", "is", null).order("started_at", { ascending: false }).limit(10),
    supabase.from("food_logs").select("logged_on, meal, name, calories, protein_g").gte("logged_on", days[0]).lte("logged_on", today),
    getBalanceInputs(supabase, days),
  ]);

  const weighIns = (weights ?? []).map((w) => ({ date: w.measured_on, weightKg: Number(w.weight_kg) }));
  const latestKg = weighIns[0]?.weightKg ?? (plan ? Number(plan.start_weight_kg) : null);
  const energy = plan && latestKg ? { bmr: plan.bmr, tdee: plan.tdee, calorieTarget: plan.calorie_target, weightKg: latestKg } : null;

  const { data: setCounts } = workouts?.length
    ? await supabase.from("workout_sets").select("workout_log_id").in("workout_log_id", workouts.map((w) => w.id)).neq("set_type", "warmup")
    : { data: [] as { workout_log_id: string }[] };

  return {
    today,
    profile: {
      ageYears: profile?.date_of_birth ? ageFromDob(profile.date_of_birth, today) : null,
      sex: profile?.sex ?? null,
      heightCm: profile?.height_cm === null || profile?.height_cm === undefined ? null : Number(profile.height_cm),
      experience: profile?.experience_level ?? null,
      displayName: profile?.display_name ?? null,
    },
    plan: plan
      ? {
          goal: plan.goal,
          calorieTarget: plan.calorie_target,
          trainingDayCalories: plan.training_day_calories,
          restDayCalories: plan.rest_day_calories,
          proteinG: plan.protein_g,
          fatG: plan.fat_g,
          carbG: plan.carb_g,
          bmr: plan.bmr,
          tdee: plan.tdee,
          weeklyRateKg: Number(plan.weekly_rate_kg),
          startWeightKg: Number(plan.start_weight_kg),
          targetWeightKg: plan.target_weight_kg === null ? null : Number(plan.target_weight_kg),
          targetDate: plan.target_date,
          trainingDays: plan.training_days,
          minutesPerSession: plan.minutes_per_session,
        }
      : null,
    weight: {
      latestKg,
      avg7Kg: rollingAverage(weighIns).at(-1)?.avgKg ?? null,
      trendKgPerWeek: linearTrend(weighIns, today)?.kgPerWeek ?? null,
    },
    days: inputs.map((d) => {
      const dayFoods = (foods ?? []).filter((f) => f.logged_on === d.date);
      const b = energy ? dayBalance(d, energy) : null;
      return {
        date: d.date,
        eatenKcal: d.intakeKcal === null ? null : Math.round(d.intakeKcal),
        proteinG: dayFoods.length ? Math.round(dayFoods.reduce((t, f) => t + Number(f.protein_g), 0)) : null,
        balanceKcal: b?.balance ?? null,
        activityKcal: Math.round((d.appleActiveKcal ?? 0) + d.manualKcal + (d.appleActiveKcal === null ? d.importedWorkoutKcal : 0)),
      };
    }),
    workouts: (workouts ?? []).map((w) => ({
      date: w.performed_on,
      name: w.name,
      workingSets: (setCounts ?? []).filter((s) => s.workout_log_id === w.id).length,
    })),
    todayFoods: (foods ?? [])
      .filter((f) => f.logged_on === today)
      .map((f) => ({ meal: f.meal, name: f.name, kcal: Math.round(Number(f.calories)) })),
  };
}
