import { assertFinite } from "./assert";
import { FAT_FRACTION, KCAL_PER_G, PROTEIN_G_PER_KG } from "./constants";
import type { Goal, SafetyFlag } from "./types";

export interface Macros {
  proteinG: number;
  fatG: number;
  carbG: number;
  flags: SafetyFlag[];
}

/**
 * Protein by body weight (2.0 g/kg when losing, 1.8 otherwise — inside 1.6–2.2),
 * fat as a share of calories (25% when losing, 30% otherwise), carbs = remainder.
 * A negative carb remainder is reported as 0 g and flagged.
 */
export function calcMacros(calories: number, weightKg: number, goal: Goal): Macros {
  assertFinite("calories", calories, Number.MIN_VALUE);
  assertFinite("weightKg", weightKg, Number.MIN_VALUE);
  const gPerKg = PROTEIN_G_PER_KG[goal];
  const fatFraction = FAT_FRACTION[goal];
  if (gPerKg === undefined || fatFraction === undefined) throw new RangeError("unknown goal");

  const proteinG = Math.round(weightKg * gPerKg);
  const fatG = Math.round((calories * fatFraction) / KCAL_PER_G.fat);
  const remainingKcal = calories - proteinG * KCAL_PER_G.protein - fatG * KCAL_PER_G.fat;

  const flags: SafetyFlag[] = [];
  if (remainingKcal < 0) flags.push("CARBS_NEGATIVE");
  const carbG = Math.max(0, Math.round(remainingKcal / KCAL_PER_G.carbs));

  return { proteinG, fatG, carbG, flags };
}
