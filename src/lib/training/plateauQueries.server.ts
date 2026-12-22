import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { addDays } from "@/lib/nutrition";
import type { SetType } from "@/lib/workouts/records";
import type { TrackingType } from "@/lib/workouts/tracking";
import { plateauHint, type PlateauHint, type PlateauSession } from "./plateau";

type Client = SupabaseClient<Database>;
const SET_TYPES: readonly SetType[] = ["warmup", "normal", "drop", "failure"];
/** How far back to look: enough for 4+ sessions over 3+ weeks with room for gaps. */
const LOOKBACK_DAYS = 180;
const MAX_ROWS = 3000;

/**
 * Plateau hints for the exercises in a live workout (RLS: the user's own finished workouts only). Exercises already in
 * the workout and avoided ones are never suggested as alternatives. Returns only the exercises that are on a plateau.
 */
export async function getPlateauHints(
  supabase: Client,
  input: { slugs: readonly string[]; workoutId: string; today: string; avoid: readonly string[]; trackingType: (slug: string) => TrackingType },
): Promise<Record<string, PlateauHint>> {
  if (input.slugs.length === 0) return {};
  const { data, error } = await supabase
    .from("workout_sets")
    .select("workout_log_id, exercise_slug, set_type, weight_kg, reps, workout_logs!inner(performed_on, finished_at, is_deload)")
    .in("exercise_slug", input.slugs as string[])
    .neq("workout_log_id", input.workoutId)
    .not("workout_logs.finished_at", "is", null)
    .gte("workout_logs.performed_on", addDays(input.today, -LOOKBACK_DAYS))
    .order("id")
    .limit(MAX_ROWS);
  if (error || !data) return {};

  const bySlug = new Map<string, Map<string, PlateauSession & { sets: PlateauSession["sets"][number][] }>>();
  for (const r of data) {
    const w = (Array.isArray(r.workout_logs) ? r.workout_logs[0] : r.workout_logs) as { performed_on: string; finished_at: string | null; is_deload: boolean } | null;
    if (!w || !w.finished_at) continue;
    const sessions = bySlug.get(r.exercise_slug) ?? new Map();
    const s = sessions.get(r.workout_log_id) ?? { date: w.performed_on, isDeload: w.is_deload, sets: [] };
    s.sets.push({
      setType: SET_TYPES.includes(r.set_type as SetType) ? (r.set_type as SetType) : "normal",
      weightKg: r.weight_kg === null ? null : Number(r.weight_kg),
      reps: r.reps,
    });
    sessions.set(r.workout_log_id, s);
    bySlug.set(r.exercise_slug, sessions);
  }

  const out: Record<string, PlateauHint> = {};
  for (const slug of input.slugs) {
    const sessions = bySlug.get(slug);
    if (!sessions) continue;
    const hint = plateauHint({ slug, trackingType: input.trackingType(slug), sessions: [...sessions.values()], avoid: input.avoid, exclude: input.slugs });
    if (hint) out[slug] = hint;
  }
  return out;
}
