import { z } from "zod";
import { EQUIPMENT, EXERCISES_BY_SLUG, MUSCLES } from "@/lib/training/library";
import { noPrimaryInSecondary, secondaryMusclesSchema } from "@/lib/validation/exercises";
import { placeInputSchema } from "@/lib/workouts/places";
import { keepFieldsFor, TRACKING_FIELDS, TRACKING_TYPES, type SetValues, type TrackingType } from "@/lib/workouts/tracking";

export const SET_TYPES = ["warmup", "normal", "drop", "failure"] as const;

/** Library slugs, or the user's own custom exercises (existence and ownership are checked by RLS). */
export const exerciseSlugSchema = z
  .string()
  .max(80)
  .refine((s) => EXERCISES_BY_SLUG.has(s) || /^custom-[a-z0-9]+(-[a-z0-9]+)*$/.test(s), "Unknown exercise");

export const startWorkoutSchema = z.object({ sessionId: z.uuid() });

/**
 * One set as sent by the logger (and replayed from the offline outbox). Weight is always kg and distance
 * metres, whatever units the screen shows. Which values are required depends on the exercise's tracking
 * type, checked on the server with checkSetValues(). Older queued sets (weight + reps only) still parse.
 */
export const saveSetSchema = z.object({
  workoutId: z.uuid(),
  exerciseSlug: exerciseSlugSchema,
  position: z.number().int().min(1).max(30),
  setNumber: z.number().int().min(1).max(20),
  weightKg: z.number({ error: "Enter a weight" }).min(0, "Weight can't be negative").max(1000, "That's over 1000 kg").nullable().default(null),
  reps: z.number({ error: "Enter reps" }).int("Whole reps only").min(0).max(100).nullable().default(null),
  durationSeconds: z.number({ error: "Enter a time" }).int("Whole seconds only").min(0, "Time can't be negative").max(86400, "That's over 24 hours").nullable().default(null),
  distanceM: z.number({ error: "Enter a distance" }).min(0, "Distance can't be negative").max(1_000_000, "That's over 1000 km").nullable().default(null),
  rpe: z
    .number()
    .min(5, "RPE is 5–10")
    .max(10, "RPE is 5–10")
    .refine((v) => Number.isInteger(v * 2), "Use half steps (e.g. 7.5)")
    .nullable(),
  setType: z.enum(SET_TYPES).default("normal"),
});
type ParsedSet = z.infer<typeof saveSetSchema>;
/** What the logger sends. Time and distance are optional because sets queued before they existed lack them. */
export type SaveSetInput = Omit<ParsedSet, "durationSeconds" | "distanceM"> & Partial<Pick<ParsedSet, "durationSeconds" | "distanceM">>;

export type SetCheck = { ok: true; values: SetValues } | { ok: false; fieldErrors: Record<string, string> };

/**
 * The values a set must have for its exercise's tracking type. Values the type doesn't use are dropped;
 * an empty added/assisting weight counts as 0 (plain bodyweight).
 */
export function checkSetValues(type: TrackingType, input: Partial<SetValues>): SetCheck {
  const f = TRACKING_FIELDS[type];
  const v = keepFieldsFor(type, input);
  const errors: Record<string, string> = {};
  if (f.weight === "load" && v.weightKg === null) errors.weightKg = "Enter a weight";
  if ((f.weight === "added" || f.weight === "assist") && v.weightKg === null) v.weightKg = 0;
  if (f.reps && v.reps === null) errors.reps = "Enter reps";
  if (type === "duration" && !v.durationSeconds) errors.durationSeconds = "Enter a time";
  if (type === "distance_duration" && !v.distanceM && !v.durationSeconds) errors.distanceM = "Enter a distance or a time";
  if (type === "weight_distance" && !v.distanceM) errors.distanceM = "Enter a distance";
  return Object.keys(errors).length ? { ok: false, fieldErrors: errors } : { ok: true, values: v };
}

export const idSchema = z.object({ id: z.uuid() });

export const finishWorkoutSchema = z.object({
  workoutId: z.uuid(),
  notes: z.string().trim().max(500, "Keep notes under 500 characters").optional(),
  /** The title you give the workout as you finish (unchanged when left out). */
  name: z.string().trim().min(1, "Give the workout a name").max(40, "Keep the name under 40 characters").optional(),
  /** Where you trained (Phase 16); empty = no place, left out = unchanged. */
  place: placeInputSchema.optional(),
});

export const addExerciseSchema = z.object({ workoutId: z.uuid(), exerciseSlug: exerciseSlugSchema });
export const replaceExerciseSchema = z.object({ id: z.uuid(), exerciseSlug: exerciseSlugSchema });
export const moveExerciseSchema = z.object({ id: z.uuid(), direction: z.enum(["up", "down"]) });
export const supersetSchema = z.object({ id: z.uuid(), join: z.boolean() });
/** The workout's exercise ids (workout_exercises rows) in their new order. */
export const reorderExercisesSchema = z.object({ workoutId: z.uuid(), ids: z.array(z.uuid()).min(1).max(40) });
/** Warm-ups for one exercise (workout_exercises row), worked out on the server from the working weight. */
export const warmupSchema = z.object({ id: z.uuid(), workingKg: z.number().positive("Enter a working weight first").max(1000, "That's over 1000 kg") });
export const exerciseNoteSchema = z.object({ id: z.uuid(), notes: z.string().trim().max(300, "Keep notes under 300 characters") });
export const restSchema = z.object({ id: z.uuid(), restSeconds: z.number().int().min(0).max(600), remember: z.boolean() });

export const customExerciseSchema = z
  .object({
    name: z.string().trim().min(2, "Name is too short").max(80, "Name is too long"),
    primaryMuscle: z.enum(MUSCLES, { error: "Choose a muscle" }),
    secondaryMuscles: secondaryMusclesSchema,
    equipment: z.enum(EQUIPMENT, { error: "Choose equipment" }),
    mechanic: z.enum(["compound", "isolation"]),
    trackingType: z.enum(TRACKING_TYPES, { error: "Choose how it's measured" }).default("weight_reps"),
    workoutId: z.uuid().optional(),
  })
  .superRefine(noPrimaryInSecondary);
export type CustomExerciseInput = z.infer<typeof customExerciseSchema>;

const isRealDate = (s: string) => {
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};

/**
 * Details of a finished workout from the edit screen. Date and start time are the user's local wall
 * clock; the server works out the instants (and checks nothing is in the future) with planEditedTimes().
 */
export const editWorkoutSchema = z.object({
  workoutId: z.uuid(),
  name: z.string().trim().min(1, "Give the workout a name").max(40, "Keep the name under 40 characters"),
  notes: z.string().trim().max(500, "Keep notes under 500 characters").default(""),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date")
    .refine(isRealDate, "Choose a date")
    .refine((s) => s >= "2000-01-01", "Choose a date after 2000"),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a start time"),
  durationMinutes: z
    .number({ error: "Enter how long it lasted" })
    .int("Whole minutes only")
    .min(1, "A workout lasts at least a minute")
    .max(1440, "A workout can't last more than 24 hours"),
  /** Where you trained (Phase 16); empty = clear it, left out = unchanged. */
  place: placeInputSchema.optional(),
});
export type EditWorkoutInput = z.input<typeof editWorkoutSchema>;

/** Statistics page range (days); anything else falls back to 30. */
export const statsRangeSchema = z.enum(["7", "30", "90", "365", "all"]).catch("30");
/** Year in review / year calendar year, "2026". */
export const yearSchema = z.string().regex(/^(19|20)\d{2}$/);
/** Monthly report month, "2026-11". */
export const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
