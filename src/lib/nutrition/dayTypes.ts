import { assertFinite } from "./assert";
import { KCAL_PER_G, SAFE_MIN_CALORIES } from "./constants";
import type { Sex } from "./types";

export interface DayTarget {
  calories: number;
  carbG: number;
}

export interface DayTypeSplit {
  training: DayTarget;
  rest: DayTarget;
  /** False when both day types are the same. */
  shifted: boolean;
  /** True when the shift was made smaller to respect the safe minimum or available carbs. */
  reduced: boolean;
}

/** Target gap between a training day and a rest day, as a share of the daily target (≈ ±10%). */
const GAP_FRACTION = 0.2;

/**
 * Splits the daily target into training-day and rest-day targets by moving carbs only
 * (protein and fat stay the same). The weekly total is preserved (within a few kcal of rounding),
 * and rest days never drop below the safe minimum.
 */
export function splitByDayType(input: {
  calorieTarget: number;
  carbG: number;
  liftingDays: number;
  sex: Sex;
}): DayTypeSplit {
  const { calorieTarget: target, carbG, liftingDays: T, sex } = input;
  assertFinite("calorieTarget", target, Number.MIN_VALUE);
  assertFinite("carbG", carbG, 0);
  if (!Number.isInteger(T) || T < 0 || T > 7) throw new RangeError("liftingDays must be 0-7");

  const same: DayTypeSplit = {
    training: { calories: target, carbG },
    rest: { calories: target, carbG },
    shifted: false,
    reduced: false,
  };
  const R = 7 - T;
  if (T === 0 || R === 0) return same;

  const gap = target * GAP_FRACTION;
  const wantedRestCut = (gap * T) / 7; // kcal removed from each rest day
  const maxRestCut = Math.min(Math.max(0, target - SAFE_MIN_CALORIES[sex]), carbG * KCAL_PER_G.carbs);
  const restCut = Math.min(wantedRestCut, maxRestCut);

  // Work in whole grams of carbs so calories and grams always agree.
  const restCutG = Math.floor(restCut / KCAL_PER_G.carbs);
  if (restCutG === 0) return same;
  const trainAddG = Math.round((restCutG * R) / T);

  return {
    training: { calories: target + trainAddG * KCAL_PER_G.carbs, carbG: carbG + trainAddG },
    rest: { calories: target - restCutG * KCAL_PER_G.carbs, carbG: carbG - restCutG },
    shifted: true,
    reduced: restCut < wantedRestCut,
  };
}
