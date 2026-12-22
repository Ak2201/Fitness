import { z } from "zod";

/**
 * Inputs for the live workout's exercise options (Phase 15). Kept apart from workout.ts so feature branches don't
 * collide; ids are workout_exercises rows (RLS: own workouts only).
 */

const seconds = z.number().int().min(0, "Rest can't be negative").max(600, "Up to 10 minutes");

/** Rest after sets, and optionally after warm-up sets (null = Off, the same as the normal rest; left out = unchanged). */
export const restTimesSchema = z.object({
  id: z.uuid(),
  restSeconds: seconds,
  warmupRestSeconds: seconds.nullable().optional(),
  remember: z.boolean(),
});

/** Superset this exercise with any others in the same workout. */
export const supersetWithSchema = z.object({
  id: z.uuid(),
  withIds: z.array(z.uuid()).min(1, "Pick at least one exercise").max(29),
});

/** Pins a note to the exercise so it shows in every workout; an empty note or null unpins it. */
export const pinNoteSchema = z.object({
  id: z.uuid(),
  note: z.string().trim().max(300, "Keep notes under 300 characters").nullable(),
});
