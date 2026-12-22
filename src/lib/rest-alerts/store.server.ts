import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { logFailure } from "@/lib/log";
import type { Database } from "@/types/database";
import { restAlertRow } from "./schedule";

type Db = SupabaseClient<Database>;

/** Sets (or moves) the signed-in user's one pending rest alert to `seconds` from now (RLS: own row only). */
export async function upsertRestAlert(supabase: Db, userId: string, seconds: number, now = new Date()): Promise<boolean> {
  const { error } = await supabase.from("rest_alerts").upsert(restAlertRow(userId, seconds, now), { onConflict: "user_id" });
  if (error) logFailure("rest-alert", "upsert", error);
  return !error;
}

/** Removes the pending rest alert, if any. Never throws: finishing or leaving a workout must not fail on this. */
export async function clearRestAlert(supabase: Db, userId: string): Promise<boolean> {
  try {
    const { error } = await supabase.from("rest_alerts").delete().eq("user_id", userId);
    if (error) logFailure("rest-alert", "clear", error);
    return !error;
  } catch (e) {
    logFailure("rest-alert", "clear", e);
    return false;
  }
}
