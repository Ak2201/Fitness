import { checkSafety, KCAL_PER_G, type SafetyFlag, type Sex } from "@/lib/nutrition";
import { dayTypeColumns, dayTypesFor } from "@/lib/plans/program";
import type { Database, Tables } from "@/types/database";

type PlanInsert = Database["public"]["Tables"]["plans"]["Insert"];

/**
 * The next plan version after applying a calorie change. Protein and fat stay the same; carbs absorb
 * the change (if carbs would go negative, fat takes the rest). Day-type targets and safety flags are
 * recalculated; everything else carries over.
 */
export function adjustedPlan(plan: Tables<"plans">, deltaKcal: number, sex: Sex, ageYears: number, latestWeightKg: number): PlanInsert {
  const calories = plan.calorie_target + deltaKcal;
  let carbG = plan.carb_g + Math.round(deltaKcal / KCAL_PER_G.carbs);
  let fatG = plan.fat_g;
  if (carbG < 0) {
    fatG = Math.max(0, fatG + Math.floor((carbG * KCAL_PER_G.carbs) / KCAL_PER_G.fat));
    carbG = 0;
  }
  const split = dayTypesFor({ calorieTarget: calories, carbG, trainingDays: plan.training_days, sex });
  const kept = (plan.safety_flags as SafetyFlag[]).filter((f) => !["BELOW_SAFE_MINIMUM", "UNDER_18", "AGGRESSIVE_RATE"].includes(f));
  const flags = [...new Set([...kept, ...checkSafety({ calories, sex, ageYears, weeklyRateKg: Number(plan.weekly_rate_kg), weightKg: latestWeightKg })])];

  return {
    version: plan.version + 1,
    goal: plan.goal,
    start_weight_kg: plan.start_weight_kg,
    target_weight_kg: plan.target_weight_kg,
    target_body_fat_pct: plan.target_body_fat_pct,
    weekly_rate_kg: plan.weekly_rate_kg,
    target_date: plan.target_date,
    bmr: plan.bmr,
    tdee: plan.tdee,
    calorie_target: calories,
    protein_g: plan.protein_g,
    fat_g: fatG,
    carb_g: carbG,
    safety_flags: flags,
    training_days: plan.training_days,
    minutes_per_session: plan.minutes_per_session,
    cardio_types: plan.cardio_types,
    training_focus: plan.training_focus,
    ...dayTypeColumns(split),
  };
}
