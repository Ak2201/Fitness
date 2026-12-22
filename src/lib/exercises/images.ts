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

/** What a list row needs to draw a custom exercise: its movement pattern and a short-lived link to its own picture. */
export type CustomDemoInfo = Readonly<Record<string, { pattern: string | null; imageUrl: string | null }>>;
type DemoRow = { slug: string; pattern: string | null; image_path: string | null };

/** The picture paths worth signing: well-formed exercise picture paths only, each once. */
export function signablePaths(rows: readonly DemoRow[]): string[] {
  return [...new Set(rows.flatMap((r) => (r.image_path && EXERCISE_IMAGE_PATH.test(r.image_path) ? [r.image_path] : [])))];
}

/** Joins custom exercise rows with the signed links storage returned (null when signing failed). */
export function customDemoInfo(rows: readonly DemoRow[], signed: readonly { path: string | null; signedUrl: string | null }[] | null): CustomDemoInfo {
  const urls = new Map((signed ?? []).flatMap((s) => (s.path && s.signedUrl ? [[s.path, s.signedUrl] as const] : [])));
  return Object.fromEntries(rows.map((r) => [r.slug, { pattern: r.pattern, imageUrl: r.image_path ? (urls.get(r.image_path) ?? null) : null }]));
}

/** The demo fields of a custom exercise's picker row: tracking type, pattern (from the row, else from the demo info) and picture link. */
export function customDemo(
  c: { slug: string; tracking_type?: string | null; pattern?: string | null },
  demos: CustomDemoInfo,
): { trackingType: string | null; pattern: string | null; imageUrl: string | null } {
  const d = demos[c.slug];
  return { trackingType: c.tracking_type ?? null, pattern: c.pattern ?? d?.pattern ?? null, imageUrl: d?.imageUrl ?? null };
}
