import "server-only";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { logFailure } from "@/lib/log";
import { getUserToday } from "@/lib/time/server";
import type { ProgressionRule } from "@/lib/training/progression";
import { getUnits } from "@/lib/units/queries";
import type { Database } from "@/types/database";
import { getExerciseHistory, getExerciseInfo, getExercisePrefs, getOpenWorkout } from "./queries";
import type { RoutineWorkoutRow } from "./routines";
import { workoutExerciseRows, type PlannedExercise, type WorkoutExerciseRow } from "./start";

type Client = SupabaseClient<Database>;

/** Everything the target planner needs for these exercises: history, prefs, names/types and units. */
export async function plannerInputs(supabase: Client, userId: string, slugs: readonly string[], workoutId: string | null) {
  const [{ history }, prefs, info, units] = await Promise.all([
    getExerciseHistory(supabase, slugs, workoutId),
    getExercisePrefs(supabase, slugs),
    getExerciseInfo(supabase, slugs),
    getUnits(supabase, userId),
  ]);
  return { history, prefs, info, units };
}

/**
 * Targets for each exercise are decided here on the server from the user's history, on the loadable
 * steps of the user's weight unit (stored in kg).
 */
export async function rowsFor(
  supabase: Client,
  userId: string,
  planned: readonly PlannedExercise[],
  rule: ProgressionRule | null,
  isDeload: boolean,
  workoutId: string | null,
) {
  const inputs = await plannerInputs(supabase, userId, planned.map((p) => p.exercise_slug), workoutId);
  return workoutExerciseRows({ planned, rule, isDeload, ...inputs });
}

/** Opens a new workout (or goes to the one already open, if another tab just started it). */
export async function insertWorkout(
  supabase: Client,
  values: { session_id: string | null; name: string; is_deload: boolean; routine_id?: string | null },
): Promise<string> {
  const { data, error } = await supabase
    .from("workout_logs")
    .insert({ ...values, performed_on: await getUserToday() })
    .select("id")
    .single();
  if (error?.code === "23505") {
    // Started in another tab a moment ago.
    const again = await getOpenWorkout(supabase);
    if (again) redirect(`/workout/log/${again.id}`);
  }
  if (error || !data) {
    logFailure("workout", "start", { code: error?.code });
    redirect("/workout");
  }
  return data.id;
}

/** Stores the workout's exercise list with its server-decided targets. */
export async function saveRows(supabase: Client, workoutId: string, rows: readonly (WorkoutExerciseRow | RoutineWorkoutRow)[]) {
  if (rows.length === 0) return;
  const { error } = await supabase
    .from("workout_exercises")
    .insert(rows.map((r) => ({ ...r, workout_log_id: workoutId, targets: r.targets as never })));
  if (error) logFailure("workout", "exercises insert", { code: error.code });
}
