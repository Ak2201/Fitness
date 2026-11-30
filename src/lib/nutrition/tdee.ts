import { assertFinite } from "./assert";
import { ACTIVITY_MULTIPLIERS } from "./constants";
import type { ActivityLevel } from "./types";

/** Total daily energy expenditure = BMR × activity multiplier (unrounded). */
export function calcTDEE(bmr: number, activityLevel: ActivityLevel): number {
  assertFinite("bmr", bmr, Number.MIN_VALUE);
  const multiplier = ACTIVITY_MULTIPLIERS[activityLevel];
  if (multiplier === undefined) throw new RangeError("unknown activity level");
  return bmr * multiplier;
}
