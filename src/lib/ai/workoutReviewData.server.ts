import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { getUnits } from "@/lib/units/queries";
import { getExerciseHistory, getExerciseInfo, getPreviousVolume, getWorkoutWithSets } from "@/lib/workouts/queries";
import type { ReviewInput } from "./workoutReview";

type Client = SupabaseClient<Database>;

/**
 * Everything the workout review needs, read from the database (RLS: the user's own rows only). Null when the workout
 * doesn't exist for this user, isn't finished, or has no logged sets. Notes are left out on purpose.
 */
export async function getWorkoutReviewInput(supabase: Client, userId: string, workoutId: string): Promise<ReviewInput | null> {
  const data = await getWorkoutWithSets(supabase, workoutId);
  if (!data || !data.workout.finished_at || data.sets.length === 0) return null;
  const { workout, sets } = data;

  const { data: order } = await supabase.from("workout_exercises").select("exercise_slug").eq("workout_log_id", workoutId).order("position").order("id");
  const logged = new Set(sets.map((s) => s.exercise_slug));
  const slugs = [...new Set([...(order ?? []).map((o) => o.exercise_slug).filter((s) => logged.has(s)), ...sets.map((s) => s.exercise_slug)])];
  const [{ history, bests }, info, previous, units] = await Promise.all([
    getExerciseHistory(supabase, slugs, workoutId, 1, workout.started_at),
    getExerciseInfo(supabase, slugs),
    getPreviousVolume(supabase, workout.name, workout.started_at),
    getUnits(supabase, userId),
  ]);

  const seconds = workout.duration_seconds ?? Math.round((Date.parse(workout.finished_at!) - Date.parse(workout.started_at)) / 1000);
  return {
    name: workout.name,
    date: workout.performed_on,
    durationSeconds: seconds,
    isDeload: workout.is_deload,
    previousVolumeKg: previous?.volumeKg ?? null,
    units,
    exercises: slugs.map((slug) => ({
      name: info(slug)?.name ?? slug,
      trackingType: info(slug)?.trackingType ?? "weight_reps",
      sets: sets
        .filter((s) => s.exercise_slug === slug)
        .map((s) => ({ setType: s.set_type, weightKg: s.weight_kg, reps: s.reps, durationSeconds: s.duration_seconds, distanceM: s.distance_m })),
      bestsBefore: bests.get(slug),
      lastTime: history.get(slug)?.[0] ?? null,
    })),
  };
}
