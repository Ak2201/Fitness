import { z } from "zod";

/**
 * Where a workout happened ("Home gym", "Iron Works"): an optional free-text tag on workout_logs.place. It is the
 * user's own label, only ever shown to them (never on share cards, in logs or in notifications).
 */
export const MAX_PLACE_LENGTH = 60;
/** How many recent places the finish sheet and editor offer as chips. */
export const RECENT_PLACES = 8;

/** Trimmed, with runs of whitespace folded to one space; blank → null. */
export function normalizePlace(text: string | null | undefined): string | null {
  const t = (text ?? "").replace(/\s+/g, " ").trim();
  return t ? t : null;
}

/**
 * A place as sent by the finish sheet or the editor: 1–60 characters after trimming, or empty/null to clear it.
 * Use `.optional()` where leaving it out means "don't change".
 */
export const placeInputSchema = z
  .string()
  .max(200, `Keep the place under ${MAX_PLACE_LENGTH} characters`)
  .nullable()
  .transform((s) => normalizePlace(s))
  .refine((s) => s === null || s.length <= MAX_PLACE_LENGTH, `Keep the place under ${MAX_PLACE_LENGTH} characters`);

const key = (p: string | null | undefined) => normalizePlace(p)?.toLocaleLowerCase("en") ?? null;

/** Same place, ignoring case and extra spaces. */
export function samePlace(a: string | null | undefined, b: string | null | undefined): boolean {
  const ka = key(a);
  return ka !== null && ka === key(b);
}

/** Distinct places from workouts given newest first (case and spacing ignored; the newest spelling wins), at most `limit`. */
export function recentPlaces(rows: readonly { place?: string | null }[], limit = RECENT_PLACES): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const r of rows) {
    const p = normalizePlace(r.place);
    if (!p) continue;
    const k = p.toLocaleLowerCase("en");
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(p);
    if (out.length >= limit) break;
  }
  return out;
}

/** Workouts at one place (all of them when no place is chosen). */
export function filterByPlace<T extends { place?: string | null }>(items: readonly T[], place: string | null): T[] {
  if (!normalizePlace(place)) return [...items];
  return items.filter((i) => samePlace(i.place, place));
}
