import { nextWorkingWeight, type ProgressionRule } from "@/lib/training/progression";
import { deloadPrescription } from "@/lib/training/progression";

export interface LastSet {
  weightKg: number;
  reps: number;
}

export interface Suggestion {
  weightKg: number | null;
  reason: "increase" | "repeat" | "first_time";
}

/** Today's working weight from last time's working sets (double progression). */
export function suggestWeight(lastSets: readonly LastSet[], repMax: number, incrementKg: number): Suggestion {
  const next = nextWorkingWeight(lastSets, repMax, incrementKg);
  if (next === null) return { weightKg: null, reason: "first_time" };
  const lastTop = Math.max(...lastSets.map((s) => s.weightKg));
  return { weightKg: next, reason: next > lastTop ? "increase" : "repeat" };
}

/** "60×10, 60×10, 57.5×9" */
export function formatSets(sets: readonly LastSet[]): string {
  return sets.map((s) => `${s.weightKg}×${s.reps}`).join(", ");
}

/** Sets and weight for today, adjusted for a deload week. */
export function prescriptionForWeek(
  sets: number,
  suggestedKg: number | null,
  deload: boolean,
  rule: ProgressionRule,
): { sets: number; weightKg: number | null } {
  if (!deload) return { sets, weightKg: suggestedKg };
  const d = deloadPrescription(sets, suggestedKg ?? 0, rule);
  return { sets: d.sets, weightKg: suggestedKg === null ? null : d.weightKg };
}
