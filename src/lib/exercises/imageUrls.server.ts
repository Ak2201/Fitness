import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { logFailure } from "@/lib/log";
import type { Database } from "@/types/database";
import { customDemoInfo, EXERCISE_IMAGE_BUCKET, EXERCISE_IMAGE_URL_SECONDS, signablePaths, type CustomDemoInfo } from "./images";

/**
 * Pattern and a fresh 10-minute picture link for each of the user's custom exercises, for list thumbnails (the
 * exercise picker, the routine editor). One query and one batch signing call; RLS keeps it to the user's own rows.
 * A failure only loses the pictures: the drawn demos still show.
 */
export async function getCustomExerciseDemos(supabase: SupabaseClient<Database>): Promise<CustomDemoInfo> {
  const { data: rows, error } = await supabase.from("exercises").select("slug, pattern, image_path").not("user_id", "is", null);
  if (error) {
    logFailure("exercise-image", "list-demos", error);
    return {};
  }
  const paths = signablePaths(rows ?? []);
  if (paths.length === 0) return customDemoInfo(rows ?? [], null);
  const { data: signed, error: signError } = await supabase.storage.from(EXERCISE_IMAGE_BUCKET).createSignedUrls(paths, EXERCISE_IMAGE_URL_SECONDS);
  if (signError) logFailure("exercise-image", "sign-many", signError);
  return customDemoInfo(rows ?? [], signed);
}
