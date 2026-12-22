import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { EXERCISES_BY_SLUG, MUSCLES, type Muscle } from "@/lib/training/library";
import type { DetailSession } from "./exerciseDetail";
import type { SetType } from "./records";
import type { ExerciseLookup, StatsExercise, StatsSet, StatsWorkout } from "./stats";
import { asTrackingType } from "./tracking";

type Client = SupabaseClient<Database>;

/** Supabase returns at most 1,000 rows a request, so long histories are read page by page. */
const PAGE = 1000;
const MAX_ROWS = 20_000;
const SET_TYPES: readonly SetType[] = ["warmup", "normal", "drop", "failure"];
const num = (v: number | string | null) => (v === null ? null : Number(v));
const setType = (v: string): SetType => (SET_TYPES.includes(v as SetType) ? (v as SetType) : "normal");
const asMuscle = (v: string): Muscle | null => (MUSCLES.includes(v as Muscle) ? (v as Muscle) : null);

async function allPages<T>(fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < MAX_ROWS; from += PAGE) {
    const { data, error } = await fetchPage(from, from + PAGE - 1);
    if (error || !data) break;
    out.push(...data);
    if (data.length < PAGE) break;
  }
  return out;
}

/** Name, muscles and tracking type for library and custom exercises (custom ones are RLS-scoped). */
export async function getMuscleLookup(supabase: Client, slugs: readonly string[]): Promise<ExerciseLookup> {
  const custom = slugs.filter((s) => !EXERCISES_BY_SLUG.has(s));
  const map = new Map<string, StatsExercise>();
  if (custom.length) {
    const { data } = await supabase.from("exercises").select("slug, name, primary_muscle, secondary_muscles, tracking_type").in("slug", custom);
    for (const e of data ?? []) {
      const primary = asMuscle(e.primary_muscle);
      if (!primary) continue;
      map.set(e.slug, {
        name: e.name,
        primaryMuscle: primary,
        secondaryMuscles: (e.secondary_muscles ?? []).map(asMuscle).filter((m): m is Muscle => m !== null),
        trackingType: asTrackingType(e.tracking_type),
      });
    }
  }
  return (slug) => {
    const lib = EXERCISES_BY_SLUG.get(slug);
    if (lib) return { name: lib.name, primaryMuscle: lib.primaryMuscle, secondaryMuscles: lib.secondaryMuscles, trackingType: lib.trackingType };
    return map.get(slug) ?? null;
  };
}

export interface StatsData {
  workouts: StatsWorkout[];
  sets: StatsSet[];
  lookup: ExerciseLookup;
}

/** Finished workouts dated within [from, to] (either end optional) with all their sets. */
export async function getStatsData(supabase: Client, range: { from?: string; to?: string } = {}): Promise<StatsData> {
  const workoutRows = await allPages((a, b) => {
    let q = supabase
      .from("workout_logs")
      .select("id, performed_on, started_at, finished_at, duration_seconds")
      .not("finished_at", "is", null)
      .order("started_at")
      .order("id")
      .range(a, b);
    if (range.from) q = q.gte("performed_on", range.from);
    if (range.to) q = q.lte("performed_on", range.to);
    return q;
  });
  const workouts: StatsWorkout[] = workoutRows.map((w) => ({
    id: w.id,
    date: w.performed_on,
    startedAt: w.started_at,
    durationSeconds: w.duration_seconds ?? (w.finished_at ? Math.max(0, Math.round((Date.parse(w.finished_at) - Date.parse(w.started_at)) / 1000)) : null),
  }));
  if (workouts.length === 0) return { workouts, sets: [], lookup: await getMuscleLookup(supabase, []) };

  // Filter through the parent workout instead of listing hundreds of ids in the URL.
  const setRows = await allPages((a, b) => {
    let q = supabase
      .from("workout_sets")
      .select("id, workout_log_id, exercise_slug, set_number, set_type, weight_kg, reps, duration_seconds, distance_m, workout_logs!inner(performed_on, finished_at)")
      .not("workout_logs.finished_at", "is", null)
      .order("id")
      .range(a, b);
    if (range.from) q = q.gte("workout_logs.performed_on", range.from);
    if (range.to) q = q.lte("workout_logs.performed_on", range.to);
    return q;
  });
  const ids = new Set(workouts.map((w) => w.id));
  const sets: StatsSet[] = setRows
    .filter((s) => ids.has(s.workout_log_id))
    .map((s) => ({
      workoutId: s.workout_log_id,
      exerciseSlug: s.exercise_slug,
      setNumber: s.set_number,
      setType: setType(s.set_type),
      weightKg: num(s.weight_kg),
      reps: s.reps,
      durationSeconds: s.duration_seconds,
      distanceM: num(s.distance_m),
    }));
  const lookup = await getMuscleLookup(supabase, [...new Set(sets.map((s) => s.exerciseSlug))]);
  return { workouts, sets, lookup };
}

/** Every finished session of one exercise, warm-ups included, newest first. */
export async function getExerciseSessions(supabase: Client, slug: string): Promise<DetailSession[]> {
  const rows = await allPages((a, b) =>
    supabase
      .from("workout_sets")
      .select("id, workout_log_id, set_number, set_type, weight_kg, reps, duration_seconds, distance_m, workout_logs!inner(name, performed_on, started_at, finished_at)")
      .eq("exercise_slug", slug)
      .not("workout_logs.finished_at", "is", null)
      .order("id")
      .range(a, b),
  );
  const sessions = new Map<string, DetailSession>();
  for (const r of rows) {
    const w = (Array.isArray(r.workout_logs) ? r.workout_logs[0] : r.workout_logs) as { name: string; performed_on: string; started_at: string; finished_at: string | null } | null;
    if (!w || !w.finished_at) continue;
    const s = sessions.get(r.workout_log_id) ?? { workoutId: r.workout_log_id, workoutName: w.name, date: w.performed_on, startedAt: w.started_at, sets: [] };
    s.sets.push({
      setNumber: r.set_number,
      setType: setType(r.set_type),
      weightKg: num(r.weight_kg),
      reps: r.reps,
      durationSeconds: r.duration_seconds,
      distanceM: num(r.distance_m),
    });
    sessions.set(r.workout_log_id, s);
  }
  for (const s of sessions.values()) s.sets.sort((a, b) => a.setNumber - b.setNumber);
  return [...sessions.values()].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}

/** Dates (performed_on) of finished workouts within [from, to], one per workout, for the year calendar. */
export async function getWorkoutDates(supabase: Client, from: string, to: string): Promise<string[]> {
  const rows = await allPages((a, b) =>
    supabase.from("workout_logs").select("performed_on").not("finished_at", "is", null).gte("performed_on", from).lte("performed_on", to).order("performed_on").order("id").range(a, b),
  );
  return rows.map((r) => r.performed_on);
}

/** The year of the first finished workout (for the year picker), or null when there is none. */
export async function getFirstWorkoutYear(supabase: Client): Promise<string | null> {
  const { data } = await supabase.from("workout_logs").select("performed_on").not("finished_at", "is", null).order("performed_on").limit(1).maybeSingle();
  return data?.performed_on ? data.performed_on.slice(0, 4) : null;
}

/** Everything History's Year view needs: workout dates for the year and the first year with a workout. */
export async function getYearCalendarData(supabase: Client, year: string): Promise<{ dates: string[]; firstYear: string | null }> {
  const [dates, firstYear] = await Promise.all([getWorkoutDates(supabase, `${year}-01-01`, `${year}-12-31`), getFirstWorkoutYear(supabase)]);
  return { dates, firstYear };
}
