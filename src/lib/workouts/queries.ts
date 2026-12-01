import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "@/types/database";
import { bestE1RM } from "./e1rm";

type Client = SupabaseClient<Database>;

export async function getOpenWorkout(supabase: Client): Promise<Tables<"workout_logs"> | null> {
  const { data } = await supabase.from("workout_logs").select("*").is("finished_at", null).maybeSingle();
  return data;
}

export async function getWorkoutWithSets(supabase: Client, id: string) {
  const { data: workout } = await supabase.from("workout_logs").select("*").eq("id", id).maybeSingle();
  if (!workout) return null;
  const { data: sets } = await supabase
    .from("workout_sets")
    .select("*")
    .eq("workout_log_id", id)
    .order("position")
    .order("set_number");
  return { workout, sets: (sets ?? []).map(normalizeSet) };
}

export type WorkoutSet = ReturnType<typeof normalizeSet>;
function normalizeSet(s: Tables<"workout_sets">) {
  return { ...s, weight_kg: Number(s.weight_kg), rpe: s.rpe === null ? null : Number(s.rpe) };
}

export interface LastTime {
  date: string;
  sets: { weightKg: number; reps: number }[];
}

/**
 * For each exercise: the working sets from the most recent *finished* workout that included it
 * (any session, so Upper A and Upper B share history).
 */
export async function getLastTimeByExercise(
  supabase: Client,
  slugs: readonly string[],
  excludeWorkoutId: string,
): Promise<Map<string, LastTime>> {
  const out = new Map<string, LastTime>();
  if (slugs.length === 0) return out;

  const { data: sets } = await supabase
    .from("workout_sets")
    .select("workout_log_id, exercise_slug, set_number, weight_kg, reps, set_type, created_at")
    .in("exercise_slug", slugs as string[])
    .neq("workout_log_id", excludeWorkoutId)
    .order("created_at", { ascending: false })
    .limit(500);
  if (!sets?.length) return out;

  const workoutIds = [...new Set(sets.map((s) => s.workout_log_id))];
  const { data: workouts } = await supabase
    .from("workout_logs")
    .select("id, performed_on, finished_at")
    .in("id", workoutIds)
    .not("finished_at", "is", null);
  const finished = new Map((workouts ?? []).map((w) => [w.id, w.performed_on]));

  for (const slug of slugs) {
    const latest = sets.find((s) => s.exercise_slug === slug && finished.has(s.workout_log_id));
    if (!latest) continue;
    const fromThatWorkout = sets
      .filter((s) => s.exercise_slug === slug && s.workout_log_id === latest.workout_log_id && s.set_type !== "warmup")
      .sort((a, b) => a.set_number - b.set_number)
      .map((s) => ({ weightKg: Number(s.weight_kg), reps: s.reps }));
    if (fromThatWorkout.length) out.set(slug, { date: finished.get(latest.workout_log_id)!, sets: fromThatWorkout });
  }
  return out;
}

/** Best e1RM per exercise from finished workouts that started before `before`. */
export async function getPreviousBests(supabase: Client, slugs: readonly string[], before: string): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (slugs.length === 0) return out;
  const { data: earlier } = await supabase
    .from("workout_logs")
    .select("id")
    .lt("started_at", before)
    .not("finished_at", "is", null);
  const ids = (earlier ?? []).map((w) => w.id);
  if (ids.length === 0) return out;
  const { data: sets } = await supabase
    .from("workout_sets")
    .select("exercise_slug, weight_kg, reps, set_type")
    .in("workout_log_id", ids)
    .in("exercise_slug", slugs as string[]);
  for (const slug of slugs) {
    const best = bestE1RM(
      (sets ?? []).filter((s) => s.exercise_slug === slug).map((s) => ({ weightKg: Number(s.weight_kg), reps: s.reps, isWarmup: s.set_type === "warmup" })),
    );
    if (best !== null) out.set(slug, best);
  }
  return out;
}

export async function getRecentWorkouts(supabase: Client, limit = 10) {
  const { data } = await supabase
    .from("workout_logs")
    .select("id, name, performed_on, finished_at, is_deload")
    .not("finished_at", "is", null)
    .order("started_at", { ascending: false })
    .limit(limit);
  return data ?? [];
}

/** Best e1RM per exercise per workout date, for the strength chart. */
export async function getStrengthHistory(supabase: Client) {
  const { data: workouts } = await supabase
    .from("workout_logs")
    .select("id, performed_on")
    .not("finished_at", "is", null)
    .order("performed_on")
    .limit(500);
  const ids = (workouts ?? []).map((w) => w.id);
  if (ids.length === 0) return new Map<string, { date: string; e1rm: number }[]>();
  const { data: sets } = await supabase
    .from("workout_sets")
    .select("workout_log_id, exercise_slug, weight_kg, reps, set_type")
    .in("workout_log_id", ids);
  const dateOf = new Map((workouts ?? []).map((w) => [w.id, w.performed_on]));

  const byExercise = new Map<string, Map<string, number>>();
  for (const s of sets ?? []) {
    const e = bestE1RM([{ weightKg: Number(s.weight_kg), reps: s.reps, isWarmup: s.set_type === "warmup" }]);
    if (e === null) continue;
    const date = dateOf.get(s.workout_log_id)!;
    const perDate = byExercise.get(s.exercise_slug) ?? new Map<string, number>();
    perDate.set(date, Math.max(perDate.get(date) ?? 0, e));
    byExercise.set(s.exercise_slug, perDate);
  }
  return new Map(
    [...byExercise].map(([slug, perDate]) => [
      slug,
      [...perDate].map(([date, e1rm]) => ({ date, e1rm })).sort((a, b) => a.date.localeCompare(b.date)),
    ]),
  );
}
