import { z } from "zod";
import { EQUIPMENT, EXERCISES_BY_SLUG, MUSCLES } from "@/lib/training/library";

export const SET_TYPES = ["warmup", "normal", "drop", "failure"] as const;

/** Library slugs, or the user's own custom exercises (existence and ownership are checked by RLS). */
export const exerciseSlugSchema = z
  .string()
  .max(80)
  .refine((s) => EXERCISES_BY_SLUG.has(s) || /^custom-[a-z0-9]+(-[a-z0-9]+)*$/.test(s), "Unknown exercise");

export const startWorkoutSchema = z.object({ sessionId: z.uuid() });

export const saveSetSchema = z.object({
  workoutId: z.uuid(),
  exerciseSlug: exerciseSlugSchema,
  position: z.number().int().min(1).max(30),
  setNumber: z.number().int().min(1).max(20),
  weightKg: z.number({ error: "Enter a weight" }).min(0, "Weight can't be negative").max(1000, "That's over 1000 kg"),
  reps: z.number({ error: "Enter reps" }).int("Whole reps only").min(0).max(100),
  rpe: z
    .number()
    .min(5, "RPE is 5–10")
    .max(10, "RPE is 5–10")
    .refine((v) => Number.isInteger(v * 2), "Use half steps (e.g. 7.5)")
    .nullable(),
  setType: z.enum(SET_TYPES).default("normal"),
});
export type SaveSetInput = z.infer<typeof saveSetSchema>;

export const idSchema = z.object({ id: z.uuid() });

export const finishWorkoutSchema = z.object({
  workoutId: z.uuid(),
  notes: z.string().trim().max(500, "Keep notes under 500 characters").optional(),
});

export const addExerciseSchema = z.object({ workoutId: z.uuid(), exerciseSlug: exerciseSlugSchema });
export const replaceExerciseSchema = z.object({ id: z.uuid(), exerciseSlug: exerciseSlugSchema });
export const moveExerciseSchema = z.object({ id: z.uuid(), direction: z.enum(["up", "down"]) });
export const supersetSchema = z.object({ id: z.uuid(), join: z.boolean() });
export const exerciseNoteSchema = z.object({ id: z.uuid(), notes: z.string().trim().max(300, "Keep notes under 300 characters") });
export const restSchema = z.object({ id: z.uuid(), restSeconds: z.number().int().min(0).max(600), remember: z.boolean() });

export const customExerciseSchema = z.object({
  name: z.string().trim().min(2, "Name is too short").max(80, "Name is too long"),
  primaryMuscle: z.enum(MUSCLES, { error: "Choose a muscle" }),
  equipment: z.enum(EQUIPMENT, { error: "Choose equipment" }),
  mechanic: z.enum(["compound", "isolation"]),
  workoutId: z.uuid().optional(),
});
export type CustomExerciseInput = z.infer<typeof customExerciseSchema>;
