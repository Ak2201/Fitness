import type { Macros, Nutrients } from "./types";

/** Rejects nonsense nutrition data (database typos, unit mix-ups) before it reaches the user. */
export function plausiblePer100g(m: Macros): boolean {
  const vals = [m.kcal, m.protein, m.carbs, m.fat];
  if (vals.some((v) => !Number.isFinite(v) || v < 0)) return false;
  if (m.kcal > 900) return false; // pure fat is ~900 kcal/100 g
  if (m.protein > 100 || m.carbs > 100 || m.fat > 100) return false;
  return m.protein + m.carbs + m.fat <= 105; // small allowance for rounding
}

export const round1 = (n: number) => Math.round(n * 10) / 10;

export function roundMacros(m: Macros): Macros {
  return { kcal: round1(m.kcal), protein: round1(m.protein), carbs: round1(m.carbs), fat: round1(m.fat) };
}

/** Pure salt is about 39,300 mg sodium per 100 g, so nothing real has more than 40,000. */
const MAX_SODIUM_MG_100G = 40000;

const within = (v: number | undefined, max: number): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= max;

/**
 * Fibre and sugar (g) and sodium (mg) per 100 g from a food database. A value that can't be right
 * (negative, more than the food weighs, more sodium than salt) becomes null on its own, so one typo
 * never hides the food. Null when none of the three is known.
 */
export function cleanExtra100g(raw: { fiber?: number; sugar?: number; sodiumMg?: number }): Nutrients | null {
  const out: Nutrients = {
    fiber: within(raw.fiber, 100) ? round1(raw.fiber) : null,
    sugar: within(raw.sugar, 100) ? round1(raw.sugar) : null,
    sodiumMg: within(raw.sodiumMg, MAX_SODIUM_MG_100G) ? Math.round(raw.sodiumMg) : null,
  };
  return out.fiber === null && out.sugar === null && out.sodiumMg === null ? null : out;
}
