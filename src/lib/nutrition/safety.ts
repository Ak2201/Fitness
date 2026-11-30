import { AGGRESSIVE_RATE_FRACTION, SAFE_MIN_CALORIES } from "./constants";
import type { SafetyFlag, Sex } from "./types";

export interface SafetyInput {
  calories: number;
  sex: Sex;
  ageYears: number;
  weeklyRateKg: number;
  weightKg: number;
}

/** Flags unsafe plan characteristics. Never modifies the numbers. */
export function checkSafety({ calories, sex, ageYears, weeklyRateKg, weightKg }: SafetyInput): SafetyFlag[] {
  const flags: SafetyFlag[] = [];
  if (calories < SAFE_MIN_CALORIES[sex]) flags.push("BELOW_SAFE_MINIMUM");
  if (weeklyRateKg > weightKg * AGGRESSIVE_RATE_FRACTION) flags.push("AGGRESSIVE_RATE");
  if (ageYears < 18) flags.push("UNDER_18");
  return flags;
}
