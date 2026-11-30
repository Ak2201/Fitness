import { ageFromDob, calcBMR } from "./bmr";
import { calcCalorieTarget } from "./calorieTarget";
import { calcMacros } from "./macros";
import { checkSafety } from "./safety";
import { targetWeightFromBodyFat } from "./targets";
import { calcTDEE } from "./tdee";
import { projectTimeline, weeklyRateFromTimeline } from "./timeline";
import type { ActivityLevel, Goal, SafetyFlag, Sex } from "./types";

export interface PlanInput {
  sex: Sex;
  /** YYYY-MM-DD */
  dateOfBirth: string;
  heightCm: number;
  weightKg: number;
  bodyFatPct?: number;
  activityLevel: ActivityLevel;
  goal: Goal;
  targetWeightKg?: number;
  targetBodyFatPct?: number;
  timelineWeeks?: number;
}

export interface PlanNumbers {
  ageYears: number;
  bmr: number;
  tdee: number;
  calorieTarget: number;
  dailyDelta: number;
  proteinG: number;
  fatG: number;
  carbG: number;
  targetWeightKg: number;
  weeklyRateKg: number;
  timelineWeeks: number | null;
  targetDate: string | null;
  flags: SafetyFlag[];
}

function resolveTargetWeight(input: PlanInput): number {
  if (input.goal === "maintain") return input.weightKg;
  if (input.targetWeightKg !== undefined) return input.targetWeightKg;
  if (input.bodyFatPct !== undefined && input.targetBodyFatPct !== undefined) {
    return targetWeightFromBodyFat(input.weightKg, input.bodyFatPct, input.targetBodyFatPct);
  }
  throw new RangeError("a target weight or body-fat target is required for lose/gain");
}

/**
 * Combines all nutrition calculations into the numbers stored in `plans`.
 * Pure: `today` is passed in so results are deterministic.
 */
export function buildPlan(input: PlanInput, today: string): PlanNumbers {
  const ageYears = ageFromDob(input.dateOfBirth, today);
  const bmr = calcBMR(input.sex, input.weightKg, input.heightCm, ageYears);
  const tdee = calcTDEE(bmr, input.activityLevel);

  const targetWeightKg = resolveTargetWeight(input);

  let weeklyRateKg = 0;
  if (input.goal !== "maintain") {
    if (input.timelineWeeks === undefined) throw new RangeError("a timeline is required for lose/gain");
    weeklyRateKg = weeklyRateFromTimeline(input.weightKg, targetWeightKg, input.timelineWeeks);
  }

  const target = calcCalorieTarget(Math.round(tdee), input.goal, weeklyRateKg);

  // On a cut, base protein on the goal weight so very heavy users don't get extreme protein targets.
  const proteinRefKg = input.goal === "lose" ? Math.min(input.weightKg, targetWeightKg) : input.weightKg;
  const macros = calcMacros(target.calories, proteinRefKg, input.goal);

  const timeline =
    input.goal === "maintain"
      ? { weeks: null, targetDate: null }
      : projectTimeline(input.weightKg, targetWeightKg, weeklyRateKg, today);

  const flags = [
    ...target.flags,
    ...macros.flags,
    ...checkSafety({
      calories: target.calories,
      sex: input.sex,
      ageYears,
      weeklyRateKg,
      weightKg: input.weightKg,
    }),
  ];

  return {
    ageYears,
    bmr: Math.round(bmr),
    tdee: Math.round(tdee),
    calorieTarget: target.calories,
    dailyDelta: target.dailyDelta,
    proteinG: macros.proteinG,
    fatG: macros.fatG,
    carbG: macros.carbG,
    targetWeightKg,
    weeklyRateKg,
    timelineWeeks: timeline.weeks,
    targetDate: timeline.targetDate,
    flags: [...new Set(flags)],
  };
}
