import { assertFinite } from "./assert";

/**
 * Weight at which the target body-fat % is reached, assuming lean mass stays constant.
 * Rounded to 0.1 kg.
 */
export function targetWeightFromBodyFat(
  weightKg: number,
  currentBodyFatPct: number,
  targetBodyFatPct: number,
): number {
  assertFinite("weightKg", weightKg, Number.MIN_VALUE);
  assertFinite("currentBodyFatPct", currentBodyFatPct, 0, 99);
  assertFinite("targetBodyFatPct", targetBodyFatPct, 0, 99);
  const leanKg = weightKg * (1 - currentBodyFatPct / 100);
  return Math.round((leanKg / (1 - targetBodyFatPct / 100)) * 10) / 10;
}
