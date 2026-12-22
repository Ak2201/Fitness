import { setExerciseImage } from "@/app/(app)/workout/exercises/imageActions";
import { reencodePhoto } from "@/components/workout/photos/reencode";
import { EXERCISE_IMAGE_BUCKET, exerciseImagePath } from "@/lib/exercises/images";
import { createClient } from "@/lib/supabase/client";

export type PictureResult = { ok: true } | { ok: false; error: string };

export const UPLOAD_FAILED = "Couldn't upload that picture. Check your connection and try again.";

/**
 * Puts a picture on one of your custom exercises: re-encodes it in the browser (which strips location and other
 * metadata), uploads it to your own private folder, then asks the server to link it (the server checks the path, the
 * exercise and the file again). Without `userId` it is read from the signed-in browser session. Never throws.
 */
export async function uploadExercisePicture(slug: string, file: File, userId?: string): Promise<PictureResult> {
  try {
    const { blob } = await reencodePhoto(file);
    const supabase = createClient();
    const owner = userId ?? (await supabase.auth.getSession()).data.session?.user.id;
    if (!owner) return { ok: false, error: "You're signed out. Sign in again to add a picture." };
    const path = exerciseImagePath(owner, crypto.randomUUID());
    const { error } = await supabase.storage.from(EXERCISE_IMAGE_BUCKET).upload(path, blob, { contentType: "image/jpeg", upsert: false });
    if (error) return { ok: false, error: UPLOAD_FAILED };
    return await setExerciseImage({ slug, path });
  } catch {
    return { ok: false, error: UPLOAD_FAILED };
  }
}
