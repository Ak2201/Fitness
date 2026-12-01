import { estimate1RM } from "./e1rm";

export type SetType = "warmup" | "normal" | "drop" | "failure";
export type RecordKind = "weight" | "e1rm" | "volume";

export interface ExerciseBests {
  heaviestKg: number | null;
  bestE1RM: number | null;
  /** Best single set: weight × reps. */
  bestSetVolume: number | null;
}

export interface RecordSet {
  weightKg: number;
  reps: number;
  setType: SetType;
}

const counts = (s: RecordSet) => s.setType !== "warmup" && s.reps > 0;
const max = (a: number | null, b: number | null) => (a === null ? b : b === null ? a : Math.max(a, b));

export function bestsFrom(sets: readonly RecordSet[]): ExerciseBests {
  let b: ExerciseBests = { heaviestKg: null, bestE1RM: null, bestSetVolume: null };
  for (const s of sets) {
    if (!counts(s)) continue;
    b = {
      heaviestKg: max(b.heaviestKg, s.weightKg > 0 ? s.weightKg : null),
      bestE1RM: max(b.bestE1RM, estimate1RM(s.weightKg, s.reps)),
      bestSetVolume: max(b.bestSetVolume, s.weightKg > 0 ? s.weightKg * s.reps : null),
    };
  }
  return b;
}

/**
 * Which records each set (in logged order) beats: compared with earlier workouts and with earlier sets
 * in this workout. Nothing counts as a record the very first time an exercise is done.
 */
export function markRecords(sets: readonly RecordSet[], previous: ExerciseBests | undefined): RecordKind[][] {
  if (!previous || (previous.heaviestKg === null && previous.bestE1RM === null && previous.bestSetVolume === null)) {
    return sets.map(() => []);
  }
  let best = { ...previous };
  return sets.map((s) => {
    if (!counts(s)) return [];
    const kinds: RecordKind[] = [];
    const e = estimate1RM(s.weightKg, s.reps);
    const vol = s.weightKg * s.reps;
    if (best.heaviestKg !== null && s.weightKg > best.heaviestKg) kinds.push("weight");
    if (e !== null && best.bestE1RM !== null && e > best.bestE1RM) kinds.push("e1rm");
    if (best.bestSetVolume !== null && vol > best.bestSetVolume) kinds.push("volume");
    best = { heaviestKg: max(best.heaviestKg, s.weightKg), bestE1RM: max(best.bestE1RM, e), bestSetVolume: max(best.bestSetVolume, vol) };
    return kinds;
  });
}

export const RECORD_LABELS: Record<RecordKind, string> = {
  weight: "Heaviest weight",
  e1rm: "Best estimated 1RM",
  volume: "Best set volume",
};
