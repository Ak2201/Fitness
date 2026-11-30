import { assertFinite } from "./assert";
import { addDays, parseISODate } from "./dates";

export interface Timeline {
  /** Whole weeks to reach target (rounded up), or null when it can't be projected. */
  weeks: number | null;
  /** YYYY-MM-DD, or null when it can't be projected. */
  targetDate: string | null;
}

export function projectTimeline(
  currentWeightKg: number,
  targetWeightKg: number,
  weeklyRateKg: number,
  startDate: string,
): Timeline {
  assertFinite("currentWeightKg", currentWeightKg, Number.MIN_VALUE);
  assertFinite("targetWeightKg", targetWeightKg, Number.MIN_VALUE);
  assertFinite("weeklyRateKg", weeklyRateKg, 0);
  parseISODate(startDate);

  const gap = Math.abs(currentWeightKg - targetWeightKg);
  if (gap === 0) return { weeks: 0, targetDate: startDate };
  if (weeklyRateKg === 0) return { weeks: null, targetDate: null };

  // Small epsilon so float noise (e.g. 8 / 0.5) doesn't round up an extra week.
  const weeks = Math.ceil(gap / weeklyRateKg - 1e-9);
  return { weeks, targetDate: addDays(startDate, weeks * 7) };
}

/** Absolute kg/week needed to go from current to target in the given weeks, rounded to 2 dp. */
export function weeklyRateFromTimeline(
  currentWeightKg: number,
  targetWeightKg: number,
  weeks: number,
): number {
  assertFinite("currentWeightKg", currentWeightKg, Number.MIN_VALUE);
  assertFinite("targetWeightKg", targetWeightKg, Number.MIN_VALUE);
  assertFinite("weeks", weeks, Number.MIN_VALUE);
  return Math.round((Math.abs(currentWeightKg - targetWeightKg) / weeks) * 100) / 100;
}
