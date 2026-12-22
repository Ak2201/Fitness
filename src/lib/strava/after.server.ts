import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { after } from "next/server";
import { logFailure } from "@/lib/log";
import { getUserTimeZone } from "@/lib/time/server";
import { isValidTimeZone } from "@/lib/time/zone";
import type { Database } from "@/types/database";
import { autoUploadToStrava } from "./service.server";

/**
 * Called by finishWorkout and the watch's finish route: queues the Strava auto-upload to run after the response (Next's
 * `after`, so it isn't cut off when the action redirects). `zone` is for callers without the time-zone cookie (the
 * watch sends x-time-zone); when missing or invalid the cookie is used. Never throws, so finishing can't fail on Strava.
 */
export async function scheduleStravaAutoUpload(supabase: SupabaseClient<Database>, userId: string, workoutId: string, zone?: string | null): Promise<void> {
  try {
    const tz = isValidTimeZone(zone ?? undefined) ? (zone as string) : await getUserTimeZone(); // read now: the request is still at hand
    after(() => autoUploadToStrava(supabase, userId, workoutId, tz));
  } catch (e) {
    logFailure("strava", "schedule auto upload", e);
  }
}
