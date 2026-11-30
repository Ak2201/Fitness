import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "@/types/database";

type Client = SupabaseClient<Database>;

export async function getLatestPlan(supabase: Client, userId: string): Promise<Tables<"plans"> | null> {
  const { data, error } = await supabase
    .from("plans")
    .select("*")
    .eq("user_id", userId)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`getLatestPlan failed (${error.code})`);
  return data;
}

export async function getProfile(supabase: Client, userId: string): Promise<Tables<"profiles"> | null> {
  const { data, error } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
  if (error) throw new Error(`getProfile failed (${error.code})`);
  return data;
}

export async function getLatestWeight(supabase: Client, userId: string): Promise<Tables<"body_metrics"> | null> {
  const { data, error } = await supabase
    .from("body_metrics")
    .select("*")
    .eq("user_id", userId)
    .order("measured_on", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`getLatestWeight failed (${error.code})`);
  return data;
}
