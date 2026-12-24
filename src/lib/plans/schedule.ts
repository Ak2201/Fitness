import { z } from "zod";
import type { Sex } from "@/lib/nutrition";
import type { CardioType } from "@/lib/training";
import { cardioDaysSchema, normalizeDays } from "@/lib/validation/schedule";
import type { Database, Tables } from "@/types/database";
import { dayTypeColumns, dayTypesFor } from "./program";

type PlanInsert = Database["public"]["Tables"]["plans"]["Insert"];

export interface TrainingSchedule {
  gymDays: number[];
  cardioDays: Partial<Record<CardioType, number[]>>;
}

const rowSchema = z.object({
  gym_days: z.array(z.number().int().min(1).max(7)).min(1).max(7),
  cardio_days: cardioDaysSchema.catch({}),
});

/** Reads a training_schedule row defensively (bad or missing data → null, so callers fall back to defaults). */
export function scheduleFromRow(row: unknown): TrainingSchedule | null {
  const parsed = rowSchema.safeParse(row);
  if (!parsed.success) return null;
  const cardioDays: TrainingSchedule["cardioDays"] = {};
  for (const [type, days] of Object.entries(parsed.data.cardio_days)) {
    if (days?.length) cardioDays[type as CardioType] = normalizeDays(days);
  }
  return { gymDays: normalizeDays(parsed.data.gym_days), cardioDays };
}

/** Schedule for building a program from a plan: only used when it agrees with the plan's training days. */
export function scheduleForPlan(schedule: TrainingSchedule | null, trainingDays: number): TrainingSchedule | null {
  return schedule && schedule.gymDays.length === trainingDays ? schedule : null;
}

/**
 * The next plan version after changing training days / cardio types. Calories, macros and goal carry
 * over (activity level, not gym days, drives TDEE); the training vs rest-day split is recalculated.
 */
export function planWithSchedule(
  plan: Tables<"plans">,
  change: { trainingDays: number; cardioTypes: readonly CardioType[] },
  sex: Sex,
): PlanInsert {
  const split = dayTypesFor({ calorieTarget: plan.calorie_target, carbG: plan.carb_g, trainingDays: change.trainingDays, sex });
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
    calorie_target: plan.calorie_target,
    protein_g: plan.protein_g,
    fat_g: plan.fat_g,
    carb_g: plan.carb_g,
    safety_flags: plan.safety_flags,
    training_days: change.trainingDays,
    minutes_per_session: plan.minutes_per_session,
    cardio_types: [...change.cardioTypes],
    training_focus: plan.training_focus,
    ...dayTypeColumns(split),
  };
}
