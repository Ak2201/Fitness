import type { ActivityLevel, Goal, Sex } from "./types";

export const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  very_active: 1.725,
};

/** Approximate energy content of 1 kg of body weight change. */
export const KCAL_PER_KG = 7700;

export const MAX_DAILY_DEFICIT = 1000;
export const MAX_DAILY_SURPLUS = 500;

/** Common clinical guidance floors; below these we flag, not clamp. */
export const SAFE_MIN_CALORIES: Record<Sex, number> = {
  male: 1500,
  female: 1200,
};

/** Weekly change above this fraction of body weight is flagged as aggressive. */
export const AGGRESSIVE_RATE_FRACTION = 0.01;

export const PROTEIN_G_PER_KG: Record<Goal, number> = {
  lose: 2.0,
  maintain: 1.8,
  gain: 1.8,
};

export const FAT_FRACTION: Record<Goal, number> = {
  lose: 0.25,
  maintain: 0.3,
  gain: 0.3,
};

export const KCAL_PER_G = { protein: 4, carbs: 4, fat: 9 } as const;
