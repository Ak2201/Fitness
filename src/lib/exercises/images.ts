/**
 * Pictures on custom exercises. Files live in the private progress-photos bucket under
 * '<user id>/exercises/<uuid>.jpg' (re-encoded in the browser first, which strips location and other metadata);
 * exercises.image_path points at the file. Shown through short-lived signed URLs only. Library exercises use the
 * built-in animated demos instead.
 */
export const EXERCISE_IMAGE_BUCKET = "progress-photos";
/** Signed links last 10 minutes and are made fresh on every visit. */
export const EXERCISE_IMAGE_URL_SECONDS = 600;

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
export const EXERCISE_IMAGE_PATH = new RegExp(`^(${UUID})/exercises/(${UUID})\\.jpg$`);

export function exerciseImageFolder(userId: string): string {
  return `${userId}/exercises`;
}
export function exerciseImagePath(userId: string, fileId: string): string {
  return `${exerciseImageFolder(userId)}/${fileId}.jpg`;
}
/** True only for '<userId>/exercises/<uuid>.jpg': no other folder, no traversal, no other file type. */
export function isExerciseImagePathFor(path: string, userId: string): boolean {
  const m = EXERCISE_IMAGE_PATH.exec(path);
  return m !== null && m[1] === userId;
}
