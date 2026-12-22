import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { SetType } from "./records";
import { RECOVERY_WINDOW_HOURS, type RecoverySet } from "./recovery";
import { getMuscleLookup } from "./statsQueries";

type Client = SupabaseClient<Database>;

const SET_TYPES: readonly SetType[] = ["warmup", "normal", "drop", "failure"];
const asSetType = (v: string): SetType => (SET_TYPES.includes(v as SetType) ? (v as SetType) : "normal");
/** Supabase returns at most 1,000 rows a request; a week of sets is a few hundred at most. */
const MAX_ROWS = 1000;

/**
 * The signed-in user's sets from finished workouts started in the last 7 days (RLS-scoped), with each
 * exercise's muscles (library or custom). Sets of exercises we can't find are left out.
 */
export async function getRecoverySets(supabase: Client, now: Date): Promise<RecoverySet[]> {
  const since = new Date(now.getTime() - RECOVERY_WINDOW_HOURS * 3_600_000).toISOString();
  const { data, error } = await supabase
    .from("workout_sets")
    .select("exercise_slug, set_type, reps, duration_seconds, distance_m, workout_logs!inner(started_at, finished_at)")
    .not("workout_logs.finished_at", "is", null)
    .gte("workout_logs.started_at", since)
    .order("id")
    .limit(MAX_ROWS);
  if (error || !data?.length) return [];

  const lookup = await getMuscleLookup(supabase, [...new Set(data.map((s) => s.exercise_slug))]);
  const out: RecoverySet[] = [];
  for (const s of data) {
    const ex = lookup(s.exercise_slug);
    if (!ex) continue;
    out.push({
      performedAt: s.workout_logs.started_at,
      setType: asSetType(s.set_type),
      primaryMuscle: ex.primaryMuscle,
      secondaryMuscles: ex.secondaryMuscles,
      trackingType: ex.trackingType,
      reps: s.reps,
      durationSeconds: s.duration_seconds,
      distanceM: s.distance_m === null ? null : Number(s.distance_m),
    });
  }
  return out;
}
