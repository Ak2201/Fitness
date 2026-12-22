import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { recentPlaces } from "./places";

/** The places you tagged most recently (distinct, newest first, at most 8). RLS: own workouts only. */
export async function getRecentPlaces(supabase: SupabaseClient<Database>): Promise<string[]> {
  const { data } = await supabase
    .from("workout_logs")
    .select("place")
    .not("place", "is", null)
    .order("started_at", { ascending: false })
    .limit(200);
  return recentPlaces(data ?? []);
}
