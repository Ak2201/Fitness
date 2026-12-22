/**
 * Photo files for "Download photos" and account deletion. Progress photos live at '<user id>/<file>' and
 * workout photos at '<user id>/workouts/<file>', custom exercise pictures at '<user id>/exercises/<file>', all in the
 * private progress-photos bucket.
 */

/** Folders to empty when the account is deleted: the sub-folders first, then the user's folder. */
export function photoFolders(userId: string): string[] {
  return [`${userId}/workouts`, `${userId}/exercises`, userId];
}

/**
 * Full paths of the files in one Storage listing. Listings aren't recursive: a sub-folder shows up as an entry with a
 * null id, which can't be removed by name (and would otherwise be listed forever), so it's skipped.
 */
export function storageFilePaths(folder: string, entries: readonly { name: string; id: string | null }[]): string[] {
  return entries.filter((e) => e.id !== null && e.id !== undefined).map((e) => `${folder}/${e.name}`);
}

/**
 * Names inside the photo ZIP: 'date-pose.jpg' for progress photos, 'workouts/date-n.jpg' for workout photos and
 * 'exercises/<exercise slug>.jpg' for custom exercise pictures.
 */
export function photoExportFiles(
  progress: readonly { taken_on: string; pose: string; storage_path: string }[],
  workouts: readonly { performed_on: string | null; storage_path: string }[],
  urlFor: ReadonlyMap<string, string>,
  exercises: readonly { slug: string; image_path: string }[] = [],
): { name: string; url: string }[] {
  const seen = new Map<string, number>();
  const files: { name: string; url: string }[] = [];
  for (const p of progress) {
    const url = urlFor.get(p.storage_path);
    if (!url) continue;
    const base = `${p.taken_on}-${p.pose}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    files.push({ name: `${base}${n > 1 ? `-${n}` : ""}.jpg`, url });
  }
  for (const w of workouts) {
    const url = urlFor.get(w.storage_path);
    if (!url) continue;
    const base = `workouts/${w.performed_on ?? "workout"}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    files.push({ name: `${base}-${n}.jpg`, url });
  }
  for (const e of exercises) {
    const url = urlFor.get(e.image_path);
    // Slugs are already safe file names (lower-case letters, digits and dashes).
    if (url && /^[a-z0-9-]{1,80}$/.test(e.slug)) files.push({ name: `exercises/${e.slug}.jpg`, url });
  }
  return files;
}
