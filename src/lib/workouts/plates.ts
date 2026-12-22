import type { WeightUnit } from "@/lib/units";

/** Standard plates in kg, heaviest first. */
export const PLATES_KG = [25, 20, 15, 10, 5, 2.5, 1.25] as const;
/** Standard plates in lb, heaviest first. */
export const PLATES_LB = [45, 35, 25, 10, 5, 2.5] as const;

/** Plates and bar choices (first is the default bar) for each unit. */
export const PLATE_SETS: Record<WeightUnit, { plates: readonly number[]; bars: readonly number[] }> = {
  kg: { plates: PLATES_KG, bars: [20, 15, 10] },
  lb: { plates: PLATES_LB, bars: [45, 35, 25] },
};

export interface PlateLoad {
  barKg: number;
  /** Plates for ONE side, heaviest first. */
  perSide: number[];
  /** Weight that couldn't be loaded (negative when the total is lighter than the bar). */
  remainderKg: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Plates heaviest first, each size once (custom lists can come in any order). */
export function sortPlates(plates: readonly number[]): number[] {
  return [...new Set(plates.filter((p) => Number.isFinite(p) && p > 0).map(r2))].sort((a, b) => b - a);
}

/** Largest per-side load (in hundredths) the exact search will try; beyond it heaviest-first is used as is. */
const EXACT_LIMIT = 100_000;

/** Fewest plates that make `side` exactly, heaviest first, or null (change-making over hundredths of a unit). */
function exactSide(side: number, plates: readonly number[]): number[] | null {
  const target = Math.round(side * 100);
  if (target > EXACT_LIMIT) return null;
  const coins = plates.map((p) => Math.round(p * 100));
  const count = new Array<number>(target + 1).fill(Infinity);
  const pick = new Array<number>(target + 1).fill(-1);
  count[0] = 0;
  for (let v = 1; v <= target; v++) {
    for (let i = 0; i < coins.length; i++) {
      const c = coins[i];
      if (c <= v && count[v - c] + 1 < count[v]) {
        count[v] = count[v - c] + 1;
        pick[v] = i;
      }
    }
  }
  if (!Number.isFinite(count[target])) return null;
  const out: number[] = [];
  for (let v = target; v > 0; v -= coins[pick[v]]) out.push(plates[pick[v]]);
  return out.sort((a, b) => b - a);
}

/**
 * Which plates go on each side of the bar for a total weight. All numbers in one unit. Plates may come in any order
 * (the user's own list); heaviest-first is tried, and when it leaves weight over an exact load is searched for.
 */
export function platesPerSide(totalKg: number, barKg = 20, plates: readonly number[] = PLATES_KG): PlateLoad {
  if (totalKg < barKg) return { barKg, perSide: [], remainderKg: r2(totalKg - barKg) };
  const sorted = sortPlates(plates);
  const half = r2((totalKg - barKg) / 2);
  let side = half;
  const perSide: number[] = [];
  for (const p of sorted) {
    while (side + 1e-9 >= p) {
      perSide.push(p);
      side = r2(side - p);
    }
  }
  if (side > 0) {
    const exact = exactSide(half, sorted);
    if (exact) return { barKg, perSide: exact, remainderKg: 0 };
  }
  return { barKg, perSide, remainderKg: r2(side * 2) };
}
