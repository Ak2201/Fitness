"use server";

import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { photoExportFiles, photoFolders, storageFilePaths } from "@/lib/export/photoFiles";
import { logFailure } from "@/lib/log";

const BUCKET = "progress-photos";

/** Short-lived links (5 minutes) to every progress and workout photo and custom exercise picture, so the browser can zip them itself. */
export async function photoDownloadLinks(): Promise<{ ok: true; files: { name: string; url: string }[] } | { ok: false; error: string }> {
  const { supabase } = await requireUser();
  const [{ data: photos, error }, { data: workoutPhotos, error: workoutError }, { data: exerciseRows, error: exerciseError }] = await Promise.all([
    supabase.from("progress_photos").select("taken_on, pose, storage_path").order("taken_on"),
    supabase.from("workout_photos").select("storage_path, created_at, workout_logs(performed_on)").order("created_at"),
    supabase.from("exercises").select("slug, image_path").not("image_path", "is", null).not("user_id", "is", null).order("slug"),
  ]);
  if (error || workoutError || exerciseError) return { ok: false, error: "Couldn't list your photos." };
  const workouts = (workoutPhotos ?? []).map((w) => ({ storage_path: w.storage_path, performed_on: w.workout_logs?.performed_on ?? null }));
  const exercises = (exerciseRows ?? []).flatMap((e) => (e.image_path ? [{ slug: e.slug, image_path: e.image_path }] : []));
  const paths = [...[...(photos ?? []), ...workouts].map((p) => p.storage_path), ...exercises.map((e) => e.image_path)];
  if (paths.length === 0) return { ok: true, files: [] };
  const { data: signed, error: signError } = await supabase.storage.from(BUCKET).createSignedUrls(paths, 300);
  if (signError) return { ok: false, error: "Couldn't prepare your photos." };
  const urls = new Map((signed ?? []).flatMap((s) => (s.path && s.signedUrl ? [[s.path, s.signedUrl] as const] : [])));
  return { ok: true, files: photoExportFiles(photos ?? [], workouts, urls, exercises) };
}

/**
 * Deletes the account and everything in it. Photo files first (through Storage): the workouts and exercises sub-folders, then the
 * user's own folder, in pages of 100. Then the account, which removes every row via ON DELETE CASCADE. Needs the
 * word DELETE typed exactly.
 */
export async function deleteAccount(input: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = z.object({ confirm: z.literal("DELETE") }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Type DELETE in capitals to confirm." };
  const { supabase, userId } = await requireUser();
  const bucket = supabase.storage.from(BUCKET);

  for (const folder of photoFolders(userId)) {
    for (let i = 0; i < 50; i++) {
      const { data: entries, error } = await bucket.list(folder, { limit: 100 });
      if (error) {
        logFailure("account", "list photos", error);
        return { ok: false, error: "Couldn't delete your photos, so nothing was deleted. Please try again." };
      }
      const paths = storageFilePaths(folder, entries ?? []);
      if (paths.length === 0) break;
      const { error: removeError } = await bucket.remove(paths);
      if (removeError) {
        logFailure("account", "remove photos", removeError);
        return { ok: false, error: "Couldn't delete your photos. Please try again." };
      }
    }
  }

  const { error } = await supabase.rpc("delete_my_account");
  if (error) {
    logFailure("account", "delete", error);
    return { ok: false, error: "Couldn't delete your account. Please try again." };
  }
  await supabase.auth.signOut().catch(() => undefined);
  return { ok: true };
}
