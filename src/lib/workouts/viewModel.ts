import { EXERCISES_BY_SLUG } from "@/lib/training/library";
import { incrementFor, type ProgressionRule } from "@/lib/training/progression";
import { prescriptionForWeek, suggestWeight, type Suggestion } from "./suggest";
import type { LastTime } from "./queries";

export interface PlannedExercise {
  exercise_slug: string;
  position: number;
  sets: number;
  rep_min: number;
  rep_max: number;
  rest_seconds: number;
}

export interface SavedSet {
  id: string;
  exercise_slug: string;
  set_number: number;
  weight_kg: number;
  reps: number;
  rpe: number | null;
}

export interface LoggerExercise {
  slug: string;
  name: string;
  position: number;
  targetSets: number;
  repMin: number | null;
  repMax: number | null;
  restSeconds: number;
  suggestion: Suggestion;
  incrementKg: number;
  lastTime: LastTime | null;
  saved: SavedSet[];
}

/**
 * What the logger shows for each exercise: today's target (deload-adjusted), a suggested weight
 * from last time, and any sets already saved. Exercises logged outside the plan are included too.
 */
export function buildLoggerExercises(input: {
  planned: readonly PlannedExercise[];
  saved: readonly SavedSet[];
  lastTime: ReadonlyMap<string, LastTime>;
  rule: ProgressionRule | null;
  isDeload: boolean;
}): LoggerExercise[] {
  const out: LoggerExercise[] = input.planned.map((p) => {
    const ex = EXERCISES_BY_SLUG.get(p.exercise_slug);
    const inc = ex && input.rule ? incrementFor(ex, input.rule) : 2.5;
    const last = input.lastTime.get(p.exercise_slug) ?? null;
    const suggestion = suggestWeight(last?.sets ?? [], p.rep_max, inc);
    const today = input.rule
      ? prescriptionForWeek(p.sets, suggestion.weightKg, input.isDeload, input.rule)
      : { sets: p.sets, weightKg: suggestion.weightKg };
    return {
      slug: p.exercise_slug,
      name: ex?.name ?? p.exercise_slug,
      position: p.position,
      targetSets: today.sets,
      repMin: p.rep_min,
      repMax: p.rep_max,
      restSeconds: p.rest_seconds,
      suggestion: { ...suggestion, weightKg: today.weightKg },
      incrementKg: inc,
      lastTime: last,
      saved: input.saved.filter((s) => s.exercise_slug === p.exercise_slug).sort((a, b) => a.set_number - b.set_number),
    };
  });

  // Sets saved for exercises that aren't in the plan (e.g. the program changed).
  const plannedSlugs = new Set(input.planned.map((p) => p.exercise_slug));
  const extra = [...new Set(input.saved.filter((s) => !plannedSlugs.has(s.exercise_slug)).map((s) => s.exercise_slug))];
  extra.forEach((slug, i) => {
    const saved = input.saved.filter((s) => s.exercise_slug === slug).sort((a, b) => a.set_number - b.set_number);
    out.push({
      slug,
      name: EXERCISES_BY_SLUG.get(slug)?.name ?? slug,
      position: out.length + i + 1,
      targetSets: saved.length,
      repMin: null,
      repMax: null,
      restSeconds: 90,
      suggestion: { weightKg: null, reason: "first_time" },
      incrementKg: 2.5,
      lastTime: input.lastTime.get(slug) ?? null,
      saved,
    });
  });
  return out;
}
