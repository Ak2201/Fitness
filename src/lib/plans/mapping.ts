import { addDays, formatISODate, parseISODate, type PlanInput, type PlanNumbers } from "@/lib/nutrition";
import type { OnboardingValues } from "@/lib/validation/onboarding";
import type { Database } from "@/types/database";

type PlanInsert = Database["public"]["Tables"]["plans"]["Insert"];
type ProfileUpdate = Database["public"]["Tables"]["profiles"]["Update"];
type BodyMetricInsert = Database["public"]["Tables"]["body_metrics"]["Insert"];

/** Onboarding answers → nutrition input. Only the target matching `targetType` is used. */
export function toPlanInput(v: OnboardingValues): PlanInput {
  const maintain = v.goal === "maintain";
  return {
    sex: v.sex,
    dateOfBirth: v.dateOfBirth,
    heightCm: v.heightCm,
    weightKg: v.weightKg,
    bodyFatPct: v.bodyFatPct,
    activityLevel: v.activityLevel,
    goal: v.goal,
    targetWeightKg: !maintain && v.targetType === "weight" ? v.targetWeightKg : undefined,
    targetBodyFatPct: !maintain && v.targetType === "bodyFat" ? v.targetBodyFatPct : undefined,
    timelineWeeks: maintain ? undefined : v.timelineWeeks,
  };
}

export function toPlanInsert(v: OnboardingValues, n: PlanNumbers, userId: string, version: number): PlanInsert {
  const input = toPlanInput(v);
  return {
    user_id: userId,
    version,
    goal: v.goal,
    start_weight_kg: v.weightKg,
    target_weight_kg: v.goal === "maintain" ? null : n.targetWeightKg,
    target_body_fat_pct: input.targetBodyFatPct ?? null,
    weekly_rate_kg: n.weeklyRateKg,
    target_date: n.targetDate,
    bmr: n.bmr,
    tdee: n.tdee,
    calorie_target: n.calorieTarget,
    protein_g: n.proteinG,
    fat_g: n.fatG,
    carb_g: n.carbG,
    safety_flags: n.flags,
    training_days: v.trainingDays,
    minutes_per_session: v.minutesPerSession,
    cardio_types: v.cardioTypes,
    training_focus: v.trainingFocus,
  };
}

export function toProfileUpdate(v: OnboardingValues): ProfileUpdate {
  const name = v.displayName?.trim();
  return {
    display_name: name ? name : null,
    date_of_birth: v.dateOfBirth,
    sex: v.sex,
    height_cm: v.heightCm,
    activity_level: v.activityLevel,
    experience_level: v.experienceLevel,
  };
}

export function toBodyMetricUpsert(v: OnboardingValues, userId: string, today: string): BodyMetricInsert {
  return { user_id: userId, measured_on: today, weight_kg: v.weightKg, body_fat_pct: v.bodyFatPct ?? null };
}

/**
 * The user's local "today" as sent by the browser, accepted only if it is within one day of the
 * server's UTC date (covers every real time zone). Otherwise the server UTC date is used.
 */
export function resolveToday(clientToday: string | undefined, now: Date = new Date()): string {
  const serverToday = formatISODate(now);
  if (!clientToday) return serverToday;
  try {
    parseISODate(clientToday);
  } catch {
    return serverToday;
  }
  const allowed = [addDays(serverToday, -1), serverToday, addDays(serverToday, 1)];
  return allowed.includes(clientToday) ? clientToday : serverToday;
}
