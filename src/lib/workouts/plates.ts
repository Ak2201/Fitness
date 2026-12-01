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

/** Which plates go on each side of the bar for a total weight (greedy works for standard plates). All numbers in one unit. */
export function platesPerSide(totalKg: number, barKg = 20, plates: readonly number[] = PLATES_KG): PlateLoad {
  if (totalKg < barKg) return { barKg, perSide: [], remainderKg: r2(totalKg - barKg) };
  let side = r2((totalKg - barKg) / 2);
  const perSide: number[] = [];
  for (const p of plates) {
    while (side + 1e-9 >= p) {
      perSide.push(p);
      side = r2(side - p);
    }
  }
  return { barKg, perSide, remainderKg: r2(side * 2) };
}
