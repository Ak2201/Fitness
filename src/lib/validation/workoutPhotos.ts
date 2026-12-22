import { z } from "zod";
import { WORKOUT_PHOTO_PATH } from "@/lib/workouts/photos";

/** A photo the browser already uploaded to '<user id>/workouts/<uuid>.jpg'; the action checks the folder is the user's own. */
export const addWorkoutPhotoSchema = z.object({
  workoutId: z.uuid(),
  path: z.string().regex(WORKOUT_PHOTO_PATH, "Unexpected file name"),
  width: z.number().int().min(1).max(4000),
  height: z.number().int().min(1).max(4000),
});
export type AddWorkoutPhotoInput = z.infer<typeof addWorkoutPhotoSchema>;

export const workoutPhotoIdSchema = z.object({ id: z.uuid() });
