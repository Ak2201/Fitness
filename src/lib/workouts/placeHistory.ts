import { z } from "zod";
import { activityDayLabel } from "@/lib/activity/format";
import { MAX_PLACE_LENGTH, normalizePlace } from "./places";

/**
 * History filtered by "Where" across every workout (not just the month on screen). The place is the user's own label:
 * it travels in a server action's body (never the app's page URL or our logs; the Supabase query itself filters on it).
 */
export const PLACE_PAGE_SIZE = 30;
/** Most chips the filter offers. */
export const MAX_HISTORY_PLACES = 100;
/** Deepest offset "Show more" may ask for (keeps a request bounded). */
export const MAX_PLACE_OFFSET = 10_000;

/** Distinct places from rows given newest first: trimmed, blanks skipped, exact spelling (the query matches exactly). */
export function distinctPlaces(rows: readonly { place?: string | null }[], limit = MAX_HISTORY_PLACES): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const r of rows) {
    const p = normalizePlace(r.place);
    if (!p || seen.has(p)) continue;
    seen.add(p);
    out.push(p);
    if (out.length >= limit) break;
  }
  return out;
}

/** Rows fetched one past the page size → the page and whether another exists. */
export function takePage<T>(rows: readonly T[], size = PLACE_PAGE_SIZE): { items: T[]; hasMore: boolean } {
  return { items: rows.slice(0, size), hasMore: rows.length > size };
}

export const placeHistoryRequestSchema = z.object({
  place: z
    .string()
    .max(200)
    .transform((s) => normalizePlace(s))
    .refine((s): s is string => s !== null && s.length <= MAX_PLACE_LENGTH, "Choose a place"),
  offset: z.number().int().min(0).max(MAX_PLACE_OFFSET).default(0),
});
export type PlaceHistoryRequest = z.infer<typeof placeHistoryRequestSchema>;

/** "2026-12-21" → "Mon, 21 Dec 2026": fixed words (no locale formatting), with the year because the list spans years. */
export function historyDayLabel(isoDate: string): string {
  const label = activityDayLabel(isoDate);
  return label === isoDate ? isoDate : `${label} ${isoDate.slice(0, 4)}`;
}
