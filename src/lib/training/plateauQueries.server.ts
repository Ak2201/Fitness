import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { addDays } from "@/lib/nutrition";
import type { TrackingType } from "@/lib/workouts/tracking";
import { groupPlateauRows, plateauHint, type PlateauHint, type PlateauRow } from "./plateau";

type Client = SupabaseClient<Database>;
/** How far back to look: enough for 4+ sessions over 3+ weeks with room for gaps. */
const LOOKBACK_DAYS = 180;
/** Supabase returns at most 1,000 rows a request, so the history is read page by page. */
const PAGE = 1000;
const MAX_ROWS = 10_000;

/**
 * Plateau hints for the exercises in a live workout (RLS: the user's own finished workouts only; warm-ups aren't read).
 * Exercises already in the workout and avoided ones are never suggested as alternatives. Only exercises on a plateau
 * are returned.
 */
export async function getPlateauHints(
  supabase: Client,
  input: { slugs: readonly string[]; workoutId: string; today: string; avoid: readonly string[]; trackingType: (slug: string) => TrackingType },
): Promise<Record<string, PlateauHint>> {
  if (input.slugs.length === 0) return {};
  const rows: PlateauRow[] = [];
  for (let from = 0; from < MAX_ROWS; from += PAGE) {
    const { data, error } = await supabase
      .from("workout_sets")
      .select(
        "id, workout_log_id, exercise_slug, set_type, weight_kg, reps, duration_seconds, distance_m, workout_logs!inner(performed_on, finished_at, is_deload)",
      )
      .in("exercise_slug", input.slugs as string[])
      .neq("workout_log_id", input.workoutId)
      .neq("set_type", "warmup")
      .not("workout_logs.finished_at", "is", null)
      .gte("workout_logs.performed_on", addDays(input.today, -LOOKBACK_DAYS))
      .order("id")
      .range(from, from + PAGE - 1);
    if (error || !data) break;
    for (const r of data) {
      const w = (Array.isArray(r.workout_logs) ? r.workout_logs[0] : r.workout_logs) as {
        performed_on: string;
        finished_at: string | null;
        is_deload: boolean;
      } | null;
      if (!w || !w.finished_at) continue;
      rows.push({
        workoutId: r.workout_log_id,
        slug: r.exercise_slug,
        date: w.performed_on,
        isDeload: w.is_deload,
        setType: r.set_type,
        weightKg: r.weight_kg,
        reps: r.reps,
        durationSeconds: r.duration_seconds,
        distanceM: r.distance_m,
      });
    }
    if (data.length < PAGE) break;
  }

  const bySlug = groupPlateauRows(rows);
  const out: Record<string, PlateauHint> = {};
  for (const slug of input.slugs) {
    const sessions = bySlug.get(slug);
    if (!sessions) continue;
    const hint = plateauHint({ slug, trackingType: input.trackingType(slug), sessions, avoid: input.avoid, exclude: input.slugs });
    if (hint) out[slug] = hint;
  }
  return out;
}
