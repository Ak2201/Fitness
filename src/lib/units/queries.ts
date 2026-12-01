import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { parseUnits, type Units } from "./index";

/** The signed-in user's display units (RLS: only their own profile is visible). */
export async function getUnits(supabase: SupabaseClient<Database>, userId: string): Promise<Units> {
  const { data } = await supabase.from("profiles").select("weight_unit, distance_unit").eq("id", userId).maybeSingle();
  return parseUnits(data);
}
