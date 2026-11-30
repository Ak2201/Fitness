import { assertFinite } from "./assert";
import { KCAL_PER_KG, MAX_DAILY_DEFICIT, MAX_DAILY_SURPLUS } from "./constants";
import type { Goal, SafetyFlag } from "./types";

export interface CalorieTarget {
  /** Whole kcal/day. */
  calories: number;
  /** Signed change from TDEE in whole kcal/day (negative = deficit). */
  dailyDelta: number;
  flags: SafetyFlag[];
}

/**
 * Daily calorie target from TDEE, goal and desired weekly rate of change.
 * The deficit is capped at 1000 kcal/day and the surplus at 500 kcal/day; a cap adds a flag.
 */
export function calcCalorieTarget(tdee: number, goal: Goal, weeklyRateKg: number): CalorieTarget {
  assertFinite("tdee", tdee, Number.MIN_VALUE);
  assertFinite("weeklyRateKg", weeklyRateKg, 0);

  const flags: SafetyFlag[] = [];
  const rawDelta = Math.round((weeklyRateKg * KCAL_PER_KG) / 7);
  let dailyDelta = 0;

  if (goal === "lose") {
    if (rawDelta > MAX_DAILY_DEFICIT) flags.push("DEFICIT_CAPPED");
    dailyDelta = -Math.min(rawDelta, MAX_DAILY_DEFICIT);
  } else if (goal === "gain") {
    if (rawDelta > MAX_DAILY_SURPLUS) flags.push("SURPLUS_CAPPED");
    dailyDelta = Math.min(rawDelta, MAX_DAILY_SURPLUS);
  } else if (goal !== "maintain") {
    throw new RangeError("unknown goal");
  }

  // `+ 0` normalises -0 to 0
  return { calories: Math.round(tdee + dailyDelta), dailyDelta: dailyDelta + 0, flags };
}
