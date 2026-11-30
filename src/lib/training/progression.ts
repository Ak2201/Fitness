import { LOWER_BODY_PATTERNS, type Exercise, type Level } from "./library";

/** Progression rule stored as data on each program (jsonb), so it can change without code changes. */
export interface ProgressionRule {
  type: "double_progression";
  /** Add weight when every working set reaches the top of the rep range. */
  incrementKg: { upperCompound: number; lowerCompound: number; isolation: number };
  deload: { everyWeeks: number; setsFactor: number; loadFactor: number };
}

export function defaultProgression(level: Level): ProgressionRule {
  return {
    type: "double_progression",
    incrementKg: { upperCompound: 2.5, lowerCompound: 5, isolation: 1 },
    deload: { everyWeeks: level === "beginner" ? 6 : 8, setsFactor: 0.5, loadFactor: 0.9 },
  };
}

export function incrementFor(exercise: Exercise, rule: ProgressionRule): number {
  if (exercise.mechanic === "isolation") return rule.incrementKg.isolation;
  return LOWER_BODY_PATTERNS.has(exercise.pattern) ? rule.incrementKg.lowerCompound : rule.incrementKg.upperCompound;
}

export interface LoggedSet {
  weightKg: number;
  reps: number;
}

/**
 * Next session's working weight: the heaviest weight used last time, plus the increment if every set
 * hit the top of the rep range. Null when there's no history yet.
 */
export function nextWorkingWeight(lastSets: readonly LoggedSet[], repMax: number, incrementKg: number): number | null {
  if (lastSets.length === 0) return null;
  const working = Math.max(...lastSets.map((s) => s.weightKg));
  const allAtTop = lastSets.every((s) => s.reps >= repMax);
  return allAtTop ? working + incrementKg : working;
}

/** Week numbers start at 1; every Nth week is a deload. */
export function isDeloadWeek(weekNumber: number, everyWeeks: number): boolean {
  return weekNumber > 0 && everyWeeks > 0 && weekNumber % everyWeeks === 0;
}

/** Round down to the plate step (epsilon guards float noise like 89.99999). */
const floorTo = (n: number, step: number) => Math.floor(n / step + 1e-9) * step;

export function deloadPrescription(sets: number, weightKg: number, rule: ProgressionRule) {
  return {
    sets: Math.max(1, Math.round(sets * rule.deload.setsFactor)),
    weightKg: floorTo(weightKg * rule.deload.loadFactor, 2.5), // never heavier than the deload factor
  };
}
