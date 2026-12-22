import { z } from "zod";
import raw from "@/data/exercises.json";
import { TRACKING_TYPES } from "@/lib/workouts/tracking";

export const PATTERNS = [
  "squat",
  "hinge",
  "lunge",
  "horizontal_push",
  "vertical_push",
  "horizontal_pull",
  "vertical_pull",
  "quad_iso",
  "hamstring_iso",
  "calf",
  "glute",
  "chest_iso",
  "lateral_delt",
  "rear_delt",
  "biceps",
  "triceps",
  "core",
  // Not used by the program generator's session templates: logged by choice.
  "carry",
  "cardio",
  "mobility",
] as const;
export type Pattern = (typeof PATTERNS)[number];

export const MUSCLES = [
  "chest",
  "back",
  "lats",
  "shoulders",
  "rear_delts",
  "traps",
  "quads",
  "hamstrings",
  "glutes",
  "calves",
  "biceps",
  "triceps",
  "forearms",
  "abs",
  "lower_back",
  "cardio",
] as const;
export type Muscle = (typeof MUSCLES)[number];

export const EQUIPMENT = [
  "barbell",
  "dumbbell",
  "machine",
  "cable",
  "bodyweight",
  "kettlebell",
  "smith_machine",
  "trap_bar",
] as const;
export type Equipment = (typeof EQUIPMENT)[number];

export const LEVELS = ["beginner", "intermediate", "advanced"] as const;
export type Level = (typeof LEVELS)[number];

/** Patterns that train the lower body: used to pick the progression increment. */
export const LOWER_BODY_PATTERNS: ReadonlySet<Pattern> = new Set([
  "squat",
  "hinge",
  "lunge",
  "quad_iso",
  "hamstring_iso",
  "calf",
  "glute",
]);

export const exerciseSchema = z.object({
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  name: z.string().min(2).max(80),
  primaryMuscle: z.enum(MUSCLES),
  secondaryMuscles: z.array(z.enum(MUSCLES)),
  equipment: z.enum(EQUIPMENT),
  pattern: z.enum(PATTERNS),
  mechanic: z.enum(["compound", "isolation"]),
  level: z.enum(LEVELS),
  trackingType: z.enum(TRACKING_TYPES),
  instructions: z.array(z.string().min(10).max(200)).min(2).max(5),
});
export type Exercise = z.infer<typeof exerciseSchema>;

/**
 * The exercise library, validated at load. Order within a pattern is the preference order
 * the generator uses (main lift first).
 */
export const EXERCISES: readonly Exercise[] = z.array(exerciseSchema).parse(raw);

/**
 * How many library entries (from the top) the program generator draws from. The library grew in Phase 15 with
 * exercises you can pick yourself; keeping the generator on the original set means existing programs and the
 * A/B variety stay exactly as they were. New entries are always appended after these.
 */
export const PROGRAM_EXERCISE_COUNT = 90;
export const PROGRAM_EXERCISES: readonly Exercise[] = EXERCISES.slice(0, PROGRAM_EXERCISE_COUNT);

export const EXERCISES_BY_SLUG: ReadonlyMap<string, Exercise> = new Map(EXERCISES.map((e) => [e.slug, e]));

const LEVEL_RANK: Record<Level, number> = { beginner: 0, intermediate: 1, advanced: 2 };

/** Exercises a lifter at `level` may be given: their level and below. */
export function allowedForLevel(exercise: Exercise, level: Level): boolean {
  return LEVEL_RANK[exercise.level] <= LEVEL_RANK[level];
}
