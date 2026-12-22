"use server";

import { requireUser } from "@/lib/auth/session";
import { logFailure } from "@/lib/log";
import { placeHistoryRequestSchema } from "@/lib/workouts/placeHistory";
import { getWorkoutsAtPlace, type HistoryItem } from "@/lib/workouts/queries";

export type PlaceHistoryResult = { ok: true; items: HistoryItem[]; hasMore: boolean } | { ok: false; error: string };

/**
 * One page of workouts at a place across all history (Phase 17). A server action, so the place travels in the request
 * body and never in a URL; it is never logged. The query runs with the user's RLS client.
 */
export async function loadWorkoutsAtPlace(input: unknown): Promise<PlaceHistoryResult> {
  const parsed = placeHistoryRequestSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Choose a place." };
  const { supabase } = await requireUser();
  try {
    const page = await getWorkoutsAtPlace(supabase, parsed.data.place, parsed.data.offset);
    return { ok: true, ...page };
  } catch (e) {
    logFailure("workout", "historyAtPlace", e);
    return { ok: false, error: "Couldn't load those workouts. Please try again." };
  }
}
