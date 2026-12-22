import type { Equipment } from "@/lib/training/library";
import { displayWeight, weightInputToKg, type WeightUnit } from "@/lib/units";
import { PLATE_SETS } from "./plates";

/** One warm-up step: a share of the working weight (0 = the empty bar) for some reps. */
export interface WarmupStep {
  percent: number;
  reps: number;
}

/** Empty bar × 10, then 40% × 8, 60% × 5 and 80% × 3 of the working weight. */
export const DEFAULT_WARMUP_STEPS: readonly WarmupStep[] = [
  { percent: 0, reps: 10 },
  { percent: 40, reps: 8 },
  { percent: 60, reps: 5 },
  { percent: 80, reps: 3 },
];

/** Equipment loaded with plates on a bar (same list as the plate calculator). */
export const BAR_EQUIPMENT: ReadonlySet<string> = new Set<Equipment>(["barbell", "smith_machine", "trap_bar"]);

export interface WarmupSet {
  weightKg: number;
  reps: number;
}

export interface WarmupOptions {
  unit: WeightUnit;
  /** Equipment name (custom exercises store it as text). */
  equipment: Equipment | (string & {});
  steps?: readonly WarmupStep[];
  /** The user's plates in their unit (any order); defaults to the standard set. */
  plates?: readonly number[];
  /** The user's bars in their unit; the first is the empty bar. Defaults to the standard bars. */
  bars?: readonly number[];
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Warm-up sets for a working weight, rounded to what can be loaded in the user's unit: on a bar,
 * the bar plus pairs of the smallest plate (2.5 kg / 5 lb steps with standard plates, or the user's own plates and bars); otherwise 2.5 kg / 5 lb steps.
 * Every warm-up is lighter than the working weight and heavier than the one before; steps that
 * would round to the same weight are dropped. Returns kg values to store.
 */
export function warmupSets(workingKg: number, { unit, equipment, steps = DEFAULT_WARMUP_STEPS, plates: myPlates, bars: myBars }: WarmupOptions): WarmupSet[] {
  if (!Number.isFinite(workingKg) || workingKg <= 0) return [];
  const working = displayWeight(workingKg, unit);
  const plates = myPlates?.some((p) => p > 0) ? myPlates.filter((p) => p > 0) : PLATE_SETS[unit].plates;
  const bars = myBars?.length ? myBars : PLATE_SETS[unit].bars;
  const onBar = BAR_EQUIPMENT.has(equipment);
  const step = onBar ? 2 * Math.min(...plates) : unit === "kg" ? 2.5 : 5;
  const floor = onBar ? bars[0] : step;
  if (working <= floor) return [];

  const out: WarmupSet[] = [];
  let last = 0;
  for (const s of [...steps].sort((a, b) => a.percent - b.percent)) {
    if (s.percent <= 0 && !onBar) continue; // nothing to lift empty without a bar
    const target = (working * Math.max(0, s.percent)) / 100;
    const weight = r2(Math.max(floor, floor + Math.round((target - floor) / step) * step));
    if (weight >= working || weight <= last) continue;
    out.push({ weightKg: weightInputToKg(weight, unit), reps: s.reps });
    last = weight;
  }
  return out;
}

export interface TargetLike {
  setNumber: number;
  weightKg: number | null;
  reps: number | null;
  setType?: "warmup" | "normal" | "drop" | "failure";
}

/** Most sets an exercise can have in one workout (matches the set-number limit in saveSet). */
export const MAX_SETS = 20;

/**
 * Puts warm-ups in front of an exercise's planned sets: the warm-ups become sets 1…n (type warm-up)
 * and every planned set moves down by n, so each working set keeps its own target.
 * Returns null when the result would be over the set limit.
 */
export function prependWarmups<T extends TargetLike>(
  targets: readonly T[],
  targetSets: number,
  warmups: readonly WarmupSet[],
): { targets: (T | TargetLike)[]; targetSets: number } | null {
  const n = warmups.length;
  if (targetSets + n > MAX_SETS) return null;
  return {
    targets: [
      ...warmups.map((w, i) => ({ setNumber: i + 1, weightKg: w.weightKg, reps: w.reps, setType: "warmup" as const })),
      ...targets.map((t) => ({ ...t, setNumber: t.setNumber + n })),
    ],
    targetSets: targetSets + n,
  };
}
