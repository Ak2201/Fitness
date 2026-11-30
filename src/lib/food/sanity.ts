import type { Macros } from "./types";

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
