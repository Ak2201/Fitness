/**
 * Photos on a finished workout. Files live in the private progress-photos bucket under
 * '<user id>/workouts/<uuid>.jpg' (re-encoded in the browser first, which strips location and other metadata);
 * a workout_photos row points at each file. Shown through short-lived signed URLs only.
 */
export const WORKOUT_PHOTO_BUCKET = "progress-photos";
export const MAX_WORKOUT_PHOTOS = 6;
/** Signed thumbnail/viewer links last 10 minutes and are made fresh on every visit. */
export const WORKOUT_PHOTO_URL_SECONDS = 600;

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
export const WORKOUT_PHOTO_PATH = new RegExp(`^(${UUID})/workouts/(${UUID})\\.jpg$`);

export function workoutPhotoFolder(userId: string): string {
  return `${userId}/workouts`;
}
export function workoutPhotoPath(userId: string, fileId: string): string {
  return `${workoutPhotoFolder(userId)}/${fileId}.jpg`;
}
/** True only for '<userId>/workouts/<uuid>.jpg': no other folder, no traversal, no other file type. */
export function isWorkoutPhotoPathFor(path: string, userId: string): boolean {
  const m = WORKOUT_PHOTO_PATH.exec(path);
  return m !== null && m[1] === userId;
}
export function canAddWorkoutPhoto(existing: number): boolean {
  return existing < MAX_WORKOUT_PHOTOS;
}
