import { requireUser } from "@/lib/auth/session";
import { WORKOUT_PHOTO_BUCKET, WORKOUT_PHOTO_URL_SECONDS } from "@/lib/workouts/photos";
import { WorkoutPhotoGallery, type WorkoutPhotoView } from "./WorkoutPhotoGallery";

/** Photos on a finished workout (server part): rows plus fresh 10-minute signed links from the private bucket. */
export async function WorkoutPhotos({ workoutId }: { workoutId: string }) {
  const { supabase, userId } = await requireUser();
  const { data: rows } = await supabase
    .from("workout_photos")
    .select("id, storage_path, width, height")
    .eq("workout_log_id", workoutId)
    .order("created_at")
    .order("id");
  const paths = (rows ?? []).map((r) => r.storage_path);
  const { data: signed } = paths.length ? await supabase.storage.from(WORKOUT_PHOTO_BUCKET).createSignedUrls(paths, WORKOUT_PHOTO_URL_SECONDS) : { data: [] };
  const urlFor = new Map((signed ?? []).flatMap((s) => (s.path && s.signedUrl ? [[s.path, s.signedUrl] as const] : [])));
  const photos: WorkoutPhotoView[] = (rows ?? []).map((r) => ({ id: r.id, url: urlFor.get(r.storage_path) ?? null, width: r.width, height: r.height }));
  return <WorkoutPhotoGallery workoutId={workoutId} userId={userId} photos={photos} />;
}
