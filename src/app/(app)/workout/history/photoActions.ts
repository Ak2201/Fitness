"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { logFailure } from "@/lib/log";
import { addWorkoutPhotoSchema, workoutPhotoIdSchema } from "@/lib/validation/workoutPhotos";
import { canAddWorkoutPhoto, isWorkoutPhotoPathFor, MAX_WORKOUT_PHOTOS, WORKOUT_PHOTO_BUCKET, workoutPhotoFolder } from "@/lib/workouts/photos";

export type PhotoActionResult = { ok: true } | { ok: false; error: string };

const NOT_SAVED: PhotoActionResult = { ok: false, error: "That photo couldn't be saved." };
function failed(step: string, e: unknown): PhotoActionResult {
  logFailure("workout-photo", step, e); // codes only, never paths or values
  return { ok: false, error: "Couldn't save that. Please try again." };
}

/**
 * Records a photo the browser re-encoded and uploaded to '<user id>/workouts/<uuid>.jpg'. Checks, in order: the
 * path is the user's own, the workout is theirs and finished, it has fewer than 6 photos, and the file is really
 * there. Whenever the photo is refused after upload, the uploaded file is removed again so nothing is left behind.
 * (The 6-photo limit is checked here, not by a database constraint, so two uploads at the same moment could both pass.)
 */
export async function addWorkoutPhoto(input: unknown): Promise<PhotoActionResult> {
  const parsed = addWorkoutPhotoSchema.safeParse(input);
  if (!parsed.success) return NOT_SAVED;
  const { supabase, userId } = await requireUser();
  const v = parsed.data;
  if (!isWorkoutPhotoPathFor(v.path, userId)) return NOT_SAVED;
  const bucket = supabase.storage.from(WORKOUT_PHOTO_BUCKET);
  const refuse = async (result: PhotoActionResult) => {
    const { error } = await bucket.remove([v.path]);
    if (error) logFailure("workout-photo", "discard", error);
    return result;
  };

  const { data: workout, error: workoutError } = await supabase.from("workout_logs").select("id, finished_at").eq("id", v.workoutId).maybeSingle();
  if (workoutError) return refuse(failed("workout", workoutError));
  if (!workout) return refuse({ ok: false, error: "That workout no longer exists." });
  if (!workout.finished_at) return refuse({ ok: false, error: "Add photos once the workout is finished." });

  const { count, error: countError } = await supabase.from("workout_photos").select("id", { count: "exact", head: true }).eq("workout_log_id", v.workoutId);
  if (countError) return refuse(failed("count", countError));
  if (!canAddWorkoutPhoto(count ?? 0)) return refuse({ ok: false, error: `A workout can have up to ${MAX_WORKOUT_PHOTOS} photos.` });

  const file = v.path.split("/").at(-1)!;
  const { data: found, error: listError } = await bucket.list(workoutPhotoFolder(userId), { search: file, limit: 1 });
  if (listError) return refuse(failed("list", listError));
  if (!found?.some((f) => f.name === file)) return { ok: false, error: "The upload didn't finish. Please try again." };

  const { error } = await supabase
    .from("workout_photos")
    .insert({ user_id: userId, workout_log_id: v.workoutId, storage_path: v.path, width: v.width, height: v.height });
  if (error) return refuse(failed("insert", error));
  revalidatePath(`/workout/history/${v.workoutId}`);
  return { ok: true };
}

/** Deletes a workout photo: the file first, then its row (RLS: only the user's own). */
export async function deleteWorkoutPhoto(input: unknown): Promise<PhotoActionResult> {
  const parsed = workoutPhotoIdSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Unknown photo." };
  const { supabase } = await requireUser();
  const { data: photo, error: findError } = await supabase.from("workout_photos").select("storage_path, workout_log_id").eq("id", parsed.data.id).maybeSingle();
  if (findError) return failed("find", findError);
  if (!photo) return { ok: false, error: "That photo is already gone." };
  const { error: fileError } = await supabase.storage.from(WORKOUT_PHOTO_BUCKET).remove([photo.storage_path]);
  if (fileError) return failed("remove", fileError);
  const { error } = await supabase.from("workout_photos").delete().eq("id", parsed.data.id);
  if (error) return failed("delete", error);
  revalidatePath(`/workout/history/${photo.workout_log_id}`);
  return { ok: true };
}
