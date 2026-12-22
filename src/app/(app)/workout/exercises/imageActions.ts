"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { EXERCISE_IMAGE_BUCKET, EXERCISE_IMAGE_URL_SECONDS, exerciseImageFolder, isExerciseImagePathFor } from "@/lib/exercises/images";
import { logFailure } from "@/lib/log";
import { exerciseImageSlugSchema, setExerciseImageSchema } from "@/lib/validation/exerciseImages";

export type ExerciseImageResult = { ok: true } | { ok: false; error: string };

const NOT_SAVED: ExerciseImageResult = { ok: false, error: "That picture couldn't be saved." };
function failed(step: string, e: unknown): ExerciseImageResult {
  logFailure("exercise-image", step, e); // codes only, never paths or values
  return { ok: false, error: "Couldn't save that. Please try again." };
}

function refresh(slug: string) {
  revalidatePath(`/workout/exercises/${slug}`);
  revalidatePath("/workout/exercises");
}

/**
 * Puts a picture the browser re-encoded and uploaded to '<user id>/exercises/<uuid>.jpg' on one of the user's own
 * custom exercises. Checks, in order: the path is the user's own, the exercise is theirs, and the file is really there.
 * A picture refused after upload is removed again; a replaced picture's old file is removed after the save.
 */
export async function setExerciseImage(input: unknown): Promise<ExerciseImageResult> {
  const parsed = setExerciseImageSchema.safeParse(input);
  if (!parsed.success) return NOT_SAVED;
  const { supabase, userId } = await requireUser();
  const v = parsed.data;
  if (!isExerciseImagePathFor(v.path, userId)) return NOT_SAVED;
  const bucket = supabase.storage.from(EXERCISE_IMAGE_BUCKET);
  const refuse = async (result: ExerciseImageResult) => {
    const { error } = await bucket.remove([v.path]);
    if (error) logFailure("exercise-image", "discard", error);
    return result;
  };

  // RLS shows library rows to everyone, so ask for the user's own rows only.
  const { data: exercise, error: findError } = await supabase
    .from("exercises")
    .select("slug, image_path")
    .eq("slug", v.slug)
    .not("user_id", "is", null)
    .maybeSingle();
  if (findError) return refuse(failed("find", findError));
  if (!exercise) return refuse({ ok: false, error: "That exercise wasn't found." });

  const file = v.path.split("/").at(-1)!;
  const { data: found, error: listError } = await bucket.list(exerciseImageFolder(userId), { search: file, limit: 1 });
  if (listError) return refuse(failed("list", listError));
  if (!found?.some((f) => f.name === file)) return { ok: false, error: "The upload didn't finish. Please try again." };

  const { error } = await supabase.from("exercises").update({ image_path: v.path }).eq("slug", v.slug).not("user_id", "is", null);
  if (error) return refuse(failed("update", error));

  const old = exercise.image_path;
  if (old && old !== v.path) {
    const { error: oldError } = await bucket.remove([old]);
    if (oldError) logFailure("exercise-image", "remove-old", oldError);
  }
  refresh(v.slug);
  return { ok: true };
}

/** Removes the picture from one of the user's custom exercises: the file first, then the link to it. */
export async function removeExerciseImage(input: unknown): Promise<ExerciseImageResult> {
  const parsed = exerciseImageSlugSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Unknown exercise." };
  const { supabase } = await requireUser();
  const { slug } = parsed.data;
  const { data: exercise, error: findError } = await supabase
    .from("exercises")
    .select("slug, image_path")
    .eq("slug", slug)
    .not("user_id", "is", null)
    .maybeSingle();
  if (findError) return failed("find", findError);
  if (!exercise?.image_path) return { ok: true };
  const { error: fileError } = await supabase.storage.from(EXERCISE_IMAGE_BUCKET).remove([exercise.image_path]);
  if (fileError) return failed("remove", fileError);
  const { error } = await supabase.from("exercises").update({ image_path: null }).eq("slug", slug).not("user_id", "is", null);
  if (error) return failed("clear", error);
  refresh(slug);
  return { ok: true };
}

/** A fresh 10-minute link to a custom exercise's picture, or null when it has none (used by the logger's How-to sheet). */
export async function exerciseImageUrl(input: unknown): Promise<{ ok: true; url: string | null } | { ok: false }> {
  const parsed = exerciseImageSlugSchema.safeParse(input);
  if (!parsed.success) return { ok: true, url: null };
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("exercises")
    .select("slug, image_path")
    .eq("slug", parsed.data.slug)
    .not("user_id", "is", null)
    .maybeSingle();
  if (error) {
    logFailure("exercise-image", "url-find", error);
    return { ok: false };
  }
  if (!data?.image_path) return { ok: true, url: null };
  const { data: signed, error: signError } = await supabase.storage.from(EXERCISE_IMAGE_BUCKET).createSignedUrl(data.image_path, EXERCISE_IMAGE_URL_SECONDS);
  if (signError || !signed) {
    logFailure("exercise-image", "sign", signError);
    return { ok: false };
  }
  return { ok: true, url: signed.signedUrl };
}
