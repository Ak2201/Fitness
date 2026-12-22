import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { parseWorkoutSettings, type WorkoutSettings } from "./settings";

/** The signed-in user's workout settings (defaults for anything not set; RLS: own profile only). */
export async function getWorkoutSettings(supabase: SupabaseClient<Database>, userId: string): Promise<WorkoutSettings> {
  const { data } = await supabase.from("profiles").select("workout_settings").eq("id", userId).maybeSingle();
  return parseWorkoutSettings(data?.workout_settings);
}
