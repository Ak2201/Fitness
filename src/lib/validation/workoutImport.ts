import { z } from "zod";
import { EQUIPMENT, MUSCLES } from "@/lib/training/library";
import { TRACKING_TYPES } from "@/lib/workouts/tracking";
import {
  EXERCISE_NOTES_MAX,
  MAX_EXERCISES_PER_WORKOUT,
  MAX_SETS_PER_BATCH,
  MAX_SETS_PER_EXERCISE,
  MAX_WORKOUTS_PER_BATCH,
  SET_TYPES,
  WORKOUT_NAME_MAX,
  WORKOUT_NOTES_MAX,
} from "@/lib/workouts/csvImport";

/** Any exercise slug shape; whether the user can see it is checked against the database. */
const slugSchema = z
  .string()
  .max(80)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Unknown exercise");

const nullableNumber = (min: number, max: number) => z.number().finite().min(min).max(max).nullable();

export const importSetSchema = z.object({
  setType: z.enum(SET_TYPES),
  // Negative weights are allowed in: some apps write assistance that way (the server keeps them only for assisted exercises).
  weightKg: nullableNumber(-1000, 1000),
  reps: nullableNumber(0, 100),
  distanceM: nullableNumber(0, 1_000_000),
  durationSeconds: nullableNumber(0, 86_400),
  rpe: nullableNumber(0, 10),
});

export const importExerciseSchema = z.object({
  slug: slugSchema,
  notes: z.string().max(EXERCISE_NOTES_MAX).nullable(),
  superset: z.number().int().min(1).max(15).nullable(),
  sets: z.array(importSetSchema).min(1).max(MAX_SETS_PER_EXERCISE),
});

export const importWorkoutSchema = z.object({
  name: z.string().trim().min(1).max(WORKOUT_NAME_MAX),
  notes: z.string().max(WORKOUT_NOTES_MAX).nullable(),
  startedAt: z.iso.datetime({ offset: true }),
  finishedAt: z.iso.datetime({ offset: true }).nullable(),
  exercises: z.array(importExerciseSchema).min(1).max(MAX_EXERCISES_PER_WORKOUT),
});

/** One server call of an import: a batch id shared by every call of the same import, and up to 100 workouts. */
export const importBatchSchema = z
  .object({
    batchId: z.uuid(),
    workouts: z.array(importWorkoutSchema).min(1).max(MAX_WORKOUTS_PER_BATCH),
  })
  .refine((b) => b.workouts.reduce((n, w) => n + w.exercises.reduce((m, e) => m + e.sets.length, 0), 0) <= MAX_SETS_PER_BATCH, {
    message: "Too many sets in one batch",
    path: ["workouts"],
  });
export type ImportBatchInput = z.infer<typeof importBatchSchema>;

/** Custom exercises to create before importing (one per unmatched name the user chose to keep). */
export const importCustomExercisesSchema = z.object({
  exercises: z
    .array(
      z.object({
        name: z.string().trim().min(2, "Name is too short").max(80, "Name is too long"),
        primaryMuscle: z.enum(MUSCLES),
        equipment: z.enum(EQUIPMENT),
        mechanic: z.enum(["compound", "isolation"]),
        trackingType: z.enum(TRACKING_TYPES),
      }),
    )
    .min(1)
    .max(200),
});
export type ImportCustomExercisesInput = z.infer<typeof importCustomExercisesSchema>;

export const undoImportSchema = z.object({ batchId: z.uuid() });
