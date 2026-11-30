import { bestE1RM, type SetForStats } from "./e1rm";

export interface SetWithExercise extends SetForStats {
  exerciseSlug: string;
}

export interface WorkoutSummary {
  workingSets: number;
  volumeKg: number;
  exercises: number;
  /** Exercises where this workout's best e1RM beats every earlier workout. */
  records: { exerciseSlug: string; e1rm: number; previous: number | null }[];
}

/** Totals for a finished workout. Warm-ups and 0-rep sets don't count. */
export function summarizeWorkout(sets: readonly SetWithExercise[], previousBest: ReadonlyMap<string, number>): WorkoutSummary {
  const working = sets.filter((s) => !s.isWarmup && s.reps > 0);
  const bySlug = new Map<string, SetWithExercise[]>();
  for (const s of working) bySlug.set(s.exerciseSlug, [...(bySlug.get(s.exerciseSlug) ?? []), s]);

  const records: WorkoutSummary["records"] = [];
  for (const [slug, list] of bySlug) {
    const best = bestE1RM(list);
    const prev = previousBest.get(slug) ?? null;
    if (best !== null && (prev === null || best > prev)) records.push({ exerciseSlug: slug, e1rm: best, previous: prev });
  }

  return {
    workingSets: working.length,
    volumeKg: Math.round(working.reduce((t, s) => t + s.weightKg * s.reps, 0)),
    exercises: bySlug.size,
    records,
  };
}
