import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { planUpcoming, sessionsBehind, type QueueInput, type UpcomingDay } from "@/lib/training/queue";
import type { LoadedProgram } from "@/lib/training/queries";
import type { Database } from "@/types/database";

type Client = SupabaseClient<Database>;

export interface Upcoming {
  days: UpcomingDay[];
  behind: number;
  queue: QueueInput;
}

/**
 * The next `horizonDays` days for the current program: lifting sessions laid over the program's gym
 * days as a queue (missed sessions move forward), based on finished workouts since the program began.
 */
export async function getUpcoming(supabase: Client, loaded: LoadedProgram, today: string, horizonDays = 7): Promise<Upcoming> {
  const lifting = loaded.sessions.filter((s) => s.kind === "lifting").sort((a, b) => a.day_of_week - b.day_of_week);
  const programStart = loaded.program.created_at.slice(0, 10);
  const [{ data: done }, { data: open }] = await Promise.all([
    supabase
      .from("workout_logs")
      .select("session_id, performed_on")
      .not("finished_at", "is", null)
      .gte("performed_on", programStart)
      .order("performed_on")
      .limit(500),
    supabase.from("workout_logs").select("session_id").is("finished_at", null).maybeSingle(),
  ]);
  const queue: QueueInput = {
    sessions: lifting.map((s) => ({ id: s.id, name: s.name })),
    gymDays: lifting.map((s) => s.day_of_week),
    programStart,
    today,
    completed: (done ?? []).map((w) => ({ sessionId: w.session_id, performedOn: w.performed_on })),
    open: open ? { sessionId: open.session_id } : null,
    horizonDays,
  };
  return { days: planUpcoming(queue), behind: sessionsBehind(queue), queue };
}
