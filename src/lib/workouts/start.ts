import type { Equipment, Exercise } from "@/lib/training/library";
import { planOverload, type PastSession, type SetTarget } from "@/lib/training/overload";
import { incrementFor, type ProgressionRule } from "@/lib/training/progression";

export interface PlannedExercise {
  exercise_slug: string;
  position: number;
  sets: number;
  rep_min: number;
  rep_max: number;
  rest_seconds: number;
}

export type ExerciseInfo = Pick<Exercise, "name" | "equipment" | "mechanic" | "pattern">;

export interface ExercisePrefs {
  restSeconds: number | null;
  incrementKg: number | null;
}

export interface WorkoutExerciseRow {
  position: number;
  exercise_slug: string;
  target_sets: number;
  rep_min: number;
  rep_max: number;
  rest_seconds: number;
  targets: SetTarget[];
  target_reason: string;
  target_note: string;
}

const DEFAULT_RULE: ProgressionRule = {
  type: "double_progression",
  incrementKg: { upperCompound: 2.5, lowerCompound: 5, isolation: 1 },
  deload: { everyWeeks: 8, setsFactor: 0.5, loadFactor: 0.9 },
};

/**
 * The exercise list for a new workout, with every set's target decided here (on the server) by the
 * progressive-overload planner. Stored with the workout so later changes never rewrite it.
 */
export function workoutExerciseRows(input: {
  planned: readonly PlannedExercise[];
  /** Newest first, per exercise. */
  history: ReadonlyMap<string, readonly PastSession[]>;
  rule: ProgressionRule | null;
  isDeload: boolean;
  prefs: ReadonlyMap<string, ExercisePrefs>;
  info: (slug: string) => ExerciseInfo | null;
}): WorkoutExerciseRow[] {
  const rule = input.rule ?? DEFAULT_RULE;
  return input.planned.map((p) => {
    const ex = input.info(p.exercise_slug);
    const pref = input.prefs.get(p.exercise_slug);
    const equipment: Equipment = ex?.equipment ?? "machine";
    const increment = pref?.incrementKg ?? (ex ? incrementFor(ex as Exercise, rule) : 2.5);
    const plan = planOverload({
      history: input.history.get(p.exercise_slug) ?? [],
      sets: p.sets,
      repMin: p.rep_min,
      repMax: p.rep_max,
      equipment,
      incrementKg: increment,
      deload: input.isDeload ? rule.deload : null,
    });
    return {
      position: p.position,
      exercise_slug: p.exercise_slug,
      target_sets: plan.sets.length,
      rep_min: p.rep_min,
      rep_max: p.rep_max,
      rest_seconds: pref?.restSeconds ?? p.rest_seconds,
      targets: plan.sets,
      target_reason: plan.reason,
      target_note: plan.explanation,
    };
  });
}

/** Defaults for an exercise added during a workout (not from the program). */
export function adHocPlanned(slug: string, position: number, info: ExerciseInfo | null): PlannedExercise {
  const isolation = info?.mechanic === "isolation";
  return { exercise_slug: slug, position, sets: 3, rep_min: isolation ? 10 : 6, rep_max: isolation ? 15 : 10, rest_seconds: isolation ? 75 : 120 };
}
