import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { Fast } from "./fasting";

export type FastRow = Fast & { id: string };

const toFast = (r: { id: string; started_at: string; ended_at: string | null; goal_hours: number }): FastRow => ({
  id: r.id,
  startedAt: r.started_at,
  endedAt: r.ended_at,
  goalHours: Number(r.goal_hours),
});

/** The newest fasts (running one included), newest first. RLS limits them to the signed-in user. */
export async function getRecentFasts(supabase: SupabaseClient<Database>, limit: number): Promise<FastRow[]> {
  const { data } = await supabase.from("fasting_logs").select("id, started_at, ended_at, goal_hours").order("started_at", { ascending: false }).limit(limit);
  return (data ?? []).map(toFast);
}

/** The running fast, if any. */
export async function getRunningFast(supabase: SupabaseClient<Database>): Promise<FastRow | null> {
  const { data } = await supabase.from("fasting_logs").select("id, started_at, ended_at, goal_hours").is("ended_at", null).maybeSingle();
  return data ? toFast(data) : null;
}
