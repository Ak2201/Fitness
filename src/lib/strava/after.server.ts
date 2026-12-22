import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { after } from "next/server";
import { logFailure } from "@/lib/log";
import { getUserTimeZone } from "@/lib/time/server";
import type { Database } from "@/types/database";
import { autoUploadToStrava } from "./service.server";

/**
 * Called by finishWorkout: queues the Strava auto-upload to run after the response (Next's `after`, so it isn't cut off
 * when the action redirects). Never throws, so finishing a workout can't fail because of Strava.
 */
export async function scheduleStravaAutoUpload(supabase: SupabaseClient<Database>, userId: string, workoutId: string): Promise<void> {
  try {
    const zone = await getUserTimeZone(); // read now: the request's cookies are still at hand
    after(() => autoUploadToStrava(supabase, userId, workoutId, zone));
  } catch (e) {
    logFailure("strava", "schedule auto upload", e);
  }
}
