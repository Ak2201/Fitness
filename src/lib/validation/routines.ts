import { z } from "zod";
import { exerciseSlugSchema, SET_TYPES } from "./workout";

/**
 * One planned set in a routine. Values are optional: a set without values takes its target from
 * progression (or last time) when the routine is started. Weight is kg and distance metres.
 */
export const routineSetSchema = z
  .object({
    type: z.enum(SET_TYPES).default("normal"),
    weightKg: z.number().min(0, "Weight can't be negative").max(1000, "That's over 1000 kg").nullable().optional(),
    reps: z.number().int("Whole reps only").min(0).max(100, "That's over 100 reps").nullable().optional(),
    repMin: z.number().int().min(1, "Reps start at 1").max(50, "Keep the range under 50 reps").nullable().optional(),
    repMax: z.number().int().min(1, "Reps start at 1").max(50, "Keep the range under 50 reps").nullable().optional(),
    durationSeconds: z.number().int("Whole seconds only").min(0).max(86400, "That's over 24 hours").nullable().optional(),
    distanceM: z.number().min(0).max(1_000_000, "That's over 1000 km").nullable().optional(),
  })
  .refine((s) => s.repMin == null || s.repMax == null || s.repMin <= s.repMax, { message: "The rep range is upside down", path: ["repMin"] });
export type RoutineSetInput = z.infer<typeof routineSetSchema>;

export const routineExerciseSchema = z.object({
  exerciseSlug: exerciseSlugSchema,
  supersetGroup: z.number().int().min(1).max(15).nullable().default(null),
  restSeconds: z.number().int().min(0, "Rest can't be negative").max(600, "Rest is at most 10 minutes").default(90),
  notes: z.string().trim().max(300, "Keep notes under 300 characters").nullable().default(null),
  sets: z.array(routineSetSchema).min(1, "Add at least one set").max(20, "That's the most sets one exercise can hold"),
});
export type RoutineExerciseInput = z.infer<typeof routineExerciseSchema>;

const nameSchema = (max: number) => z.string().trim().min(1, "Give it a name").max(max, `Keep the name under ${max} characters`);

export const saveRoutineSchema = z.object({
  id: z.uuid().nullable().default(null),
  name: nameSchema(60),
  notes: z.string().trim().max(500, "Keep notes under 500 characters").nullable().default(null),
  folderId: z.uuid().nullable().default(null),
  exercises: z
    .array(routineExerciseSchema)
    .min(1, "Add at least one exercise")
    .max(30, "That's the most exercises one routine can hold")
    .refine((list) => new Set(list.map((e) => e.exerciseSlug)).size === list.length, "Each exercise can only be in a routine once"),
});
export type SaveRoutineInput = z.input<typeof saveRoutineSchema>;

export const folderNameSchema = z.object({ name: nameSchema(40) });
export const renameFolderSchema = z.object({ id: z.uuid(), name: nameSchema(40) });
export const deleteFolderSchema = z.object({ id: z.uuid(), deleteRoutines: z.boolean().default(false) });
export const moveItemSchema = z.object({ id: z.uuid(), direction: z.enum(["up", "down"]) });
export const moveRoutineSchema = z.object({ id: z.uuid(), folderId: z.uuid().nullable() });
export const routineIdSchema = z.object({ id: z.uuid() });
export const updateRoutineFromWorkoutSchema = z.object({ workoutId: z.uuid() });
export const saveAsRoutineSchema = z.object({
  workoutId: z.uuid(),
  name: nameSchema(60),
  folderId: z.uuid().nullable().default(null),
  /** Keep this workout's weights and reps as fixed targets (otherwise targets follow progression). */
  keepValues: z.boolean().default(false),
});
export const copySessionSchema = z.object({ sessionId: z.uuid() });
