import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getLatestPlan } from "@/lib/plans/queries";
import { getProgramForPlan } from "@/lib/training/queries";
import { getUpcoming } from "@/lib/workouts/upcoming";
import type { Database } from "@/types/database";

export interface UpNextSession {
  sessionId: string;
  name: string;
  exercises: number;
  isToday: boolean;
  date: string;
}

/** The plan's next lifting session (today, or the next one in the queue), or null without a plan. */
export async function planUpNext(supabase: SupabaseClient<Database>, userId: string, today: string): Promise<UpNextSession | null> {
  const plan = await getLatestPlan(supabase, userId);
  if (!plan) return null;
  const loaded = await getProgramForPlan(supabase, plan.id);
  if (!loaded) return null;
  const next = (await getUpcoming(supabase, loaded, today, 7)).days.find((d) => d.session);
  if (!next?.session) return null;
  const exercises = loaded.sessions.find((s) => s.id === next.session!.id)?.exercises.length ?? 0;
  return { sessionId: next.session.id, name: next.session.name, exercises, isToday: next.isToday, date: next.date };
}
