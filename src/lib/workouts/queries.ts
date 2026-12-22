import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "@/types/database";
import { EXERCISES_BY_SLUG } from "@/lib/training/library";
import type { PastSession } from "@/lib/training/overload";
import { bestE1RM } from "./e1rm";
import { bestsFrom, type ExerciseBests, type SetType } from "./records";
import type { ExerciseInfo } from "./start";
import { asTrackingType, setVolumeKg } from "./tracking";
import { liveStats } from "./viewModel";
import { distinctPlaces, PLACE_PAGE_SIZE, takePage } from "./placeHistory";
import { normalizePlace } from "./places";

const numOrNull = (v: number | string | null) => (v === null ? null : Number(v));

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
  return {
    ...s,
    weight_kg: numOrNull(s.weight_kg),
    distance_m: numOrNull(s.distance_m),
    rpe: numOrNull(s.rpe),
    set_type: (SET_TYPES.includes(s.set_type as SetType) ? s.set_type : "normal") as SetType,
    target_weight_kg: numOrNull(s.target_weight_kg),
    target_distance_m: numOrNull(s.target_distance_m),
  };
}
const SET_TYPES: readonly SetType[] = ["warmup", "normal", "drop", "failure"];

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
      .map((s) => ({ weightKg: Number(s.weight_kg ?? 0), reps: s.reps ?? 0 }));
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
      (sets ?? []).filter((s) => s.exercise_slug === slug).map((s) => ({ weightKg: Number(s.weight_kg ?? 0), reps: s.reps ?? 0, isWarmup: s.set_type === "warmup" })),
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

/** Best e1RM per exercise per workout date, for the strength chart (weight × reps exercises only). */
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
  const info = await getExerciseInfo(supabase, [...new Set((sets ?? []).map((s) => s.exercise_slug))]);

  const byExercise = new Map<string, Map<string, number>>();
  for (const s of sets ?? []) {
    if ((info(s.exercise_slug)?.trackingType ?? "weight_reps") !== "weight_reps" || s.weight_kg === null || s.reps === null) continue;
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

/**
 * Per exercise, from finished workouts (excluding `excludeWorkoutId`): the last few sessions' working
 * sets (newest first, for progressive overload and the "Previous" column) and all-time bests.
 */
export async function getExerciseHistory(
  supabase: Client,
  slugs: readonly string[],
  excludeWorkoutId: string | null,
  sessionsPerExercise = 4,
  /** Only count workouts that started before this time (for looking back at an old workout). */
  before?: string,
  /**
   * routineId: take the sessions ("Previous" column) only from finished workouts of this routine (workout setting
   * "Previous from the same routine"). Bests stay all-time, so live records are never false.
   */
  opts: { routineId?: string | null } = {},
): Promise<{ history: Map<string, PastSession[]>; bests: Map<string, ExerciseBests> }> {
  const history = new Map<string, PastSession[]>();
  const bests = new Map<string, ExerciseBests>();
  if (slugs.length === 0) return { history, bests };

  let q = supabase
    .from("workout_sets")
    .select("workout_log_id, exercise_slug, set_number, weight_kg, reps, duration_seconds, distance_m, rpe, set_type, target_reps")
    .in("exercise_slug", slugs as string[])
    .order("created_at", { ascending: false })
    .limit(3000);
  if (excludeWorkoutId) q = q.neq("workout_log_id", excludeWorkoutId);
  const { data: sets } = await q;
  if (!sets?.length) return { history, bests };

  const ids = [...new Set(sets.map((s) => s.workout_log_id))];
  const [{ data: workouts }, info] = await Promise.all([
    supabase.from("workout_logs").select("id, performed_on, started_at, is_deload").in("id", ids).not("finished_at", "is", null),
    getExerciseInfo(supabase, slugs),
  ]);
  const finished = new Map((workouts ?? []).filter((w) => !before || w.started_at < before).map((w) => [w.id, w]));

  for (const slug of slugs) {
    const mine = sets.filter((s) => s.exercise_slug === slug && finished.has(s.workout_log_id));
    const type = info(slug)?.trackingType ?? "weight_reps";
    bests.set(
      slug,
      bestsFrom(
        mine.map((s) => ({
          weightKg: numOrNull(s.weight_kg),
          reps: s.reps,
          durationSeconds: s.duration_seconds,
          distanceM: numOrNull(s.distance_m),
          setType: s.set_type as SetType,
        })),
        type,
      ),
    );
    history.set(slug, sessionsFrom(mine, finished, sessionsPerExercise));
  }
  if (opts.routineId) return { history: await routineSessions(supabase, slugs, opts.routineId, excludeWorkoutId, sessionsPerExercise, before), bests };
  return { history, bests };
}

type HistorySetRow = {
  workout_log_id: string;
  set_number: number;
  weight_kg: number | string | null;
  reps: number | null;
  duration_seconds: number | null;
  distance_m: number | string | null;
  rpe: number | string | null;
  set_type: string;
  target_reps: number | null;
};
type HistoryWorkout = { id: string; performed_on: string; started_at: string; is_deload: boolean };

/** One exercise's sets → its newest finished sessions' working sets (newest first). */
function sessionsFrom(mine: readonly HistorySetRow[], finished: ReadonlyMap<string, HistoryWorkout>, n: number): PastSession[] {
  return [...new Set(mine.map((s) => s.workout_log_id))]
    .flatMap((id) => (finished.has(id) ? [finished.get(id)!] : []))
    .sort((a, b) => (a.started_at < b.started_at ? 1 : -1))
    .slice(0, n)
    .map((w) => ({
      date: w.performed_on,
      isDeload: w.is_deload,
      sets: mine
        .filter((s) => s.workout_log_id === w.id && s.set_type !== "warmup")
        .sort((a, b) => a.set_number - b.set_number)
        .map((s) => ({
          weightKg: Number(s.weight_kg ?? 0),
          reps: s.reps ?? 0,
          rpe: numOrNull(s.rpe),
          targetReps: s.target_reps,
          durationSeconds: s.duration_seconds,
          distanceM: numOrNull(s.distance_m),
        })),
    }))
    .filter((p) => p.sets.length > 0);
}

/** Sessions from the newest finished workouts of one routine only (its own query, so other workouts can't crowd it out). */
async function routineSessions(
  supabase: Client,
  slugs: readonly string[],
  routineId: string,
  excludeWorkoutId: string | null,
  sessionsPerExercise: number,
  before?: string,
): Promise<Map<string, PastSession[]>> {
  const out = new Map<string, PastSession[]>(slugs.map((slug) => [slug, []]));
  let wq = supabase
    .from("workout_logs")
    .select("id, performed_on, started_at, is_deload")
    .eq("routine_id", routineId)
    .not("finished_at", "is", null)
    .order("started_at", { ascending: false })
    .limit(60);
  if (before) wq = wq.lt("started_at", before);
  const { data: workouts } = await wq;
  const finished = new Map((workouts ?? []).filter((w) => w.id !== excludeWorkoutId).map((w) => [w.id, w]));
  if (finished.size === 0) return out;
  const { data: sets } = await supabase
    .from("workout_sets")
    .select("workout_log_id, exercise_slug, set_number, weight_kg, reps, duration_seconds, distance_m, rpe, set_type, target_reps")
    .in("workout_log_id", [...finished.keys()])
    .in("exercise_slug", slugs as string[])
    .limit(3000);
  for (const slug of slugs) out.set(slug, sessionsFrom((sets ?? []).filter((s) => s.exercise_slug === slug), finished, sessionsPerExercise));
  return out;
}

/** Name/equipment for library and custom exercises (custom ones come from the database, RLS-scoped). */
export async function getExerciseInfo(supabase: Client, slugs: readonly string[]): Promise<(slug: string) => ExerciseInfo | null> {
  const custom = slugs.filter((s) => !EXERCISES_BY_SLUG.has(s));
  const map = new Map<string, ExerciseInfo>();
  if (custom.length) {
    const { data } = await supabase.from("exercises").select("slug, name, equipment, mechanic, pattern, tracking_type").in("slug", custom);
    for (const e of data ?? []) {
      map.set(e.slug, {
        name: e.name,
        equipment: e.equipment as ExerciseInfo["equipment"],
        mechanic: e.mechanic as ExerciseInfo["mechanic"],
        pattern: e.pattern as ExerciseInfo["pattern"],
        trackingType: asTrackingType(e.tracking_type),
      });
    }
  }
  return (slug) => EXERCISES_BY_SLUG.get(slug) ?? map.get(slug) ?? null;
}

/** The user's custom exercises for the pickers (archived ones are hidden; their history stays). */
export async function getCustomExercises(supabase: Client) {
  const { data } = await supabase
    .from("exercises")
    .select("slug, name, primary_muscle, equipment, mechanic, pattern, tracking_type")
    .not("user_id", "is", null)
    .is("archived_at", null)
    .order("name");
  return data ?? [];
}

/** Every custom exercise of the user, archived ones included (the Exercises page). */
export async function getAllCustomExercises(supabase: Client) {
  const { data } = await supabase
    .from("exercises")
    .select("slug, name, primary_muscle, secondary_muscles, equipment, mechanic, tracking_type, archived_at")
    .not("user_id", "is", null)
    .order("name");
  return data ?? [];
}

/** Per-exercise rest time and weight step the user set. */
export async function getExercisePrefs(supabase: Client, slugs: readonly string[]) {
  const out = new Map<string, { restSeconds: number | null; incrementKg: number | null; note: string | null; warmupRestSeconds: number | null }>();
  if (slugs.length === 0) return out;
  const { data } = await supabase
    .from("exercise_prefs")
    .select("exercise_slug, rest_seconds, increment_kg, note, warmup_rest_seconds")
    .in("exercise_slug", slugs as string[]);
  for (const p of data ?? []) {
    out.set(p.exercise_slug, {
      restSeconds: p.rest_seconds,
      incrementKg: p.increment_kg === null ? null : Number(p.increment_kg),
      note: p.note,
      warmupRestSeconds: p.warmup_rest_seconds ?? null,
    });
  }
  return out;
}

/** Total working volume of the most recent earlier finished workout with the same name (for "vs last time"). */
export async function getPreviousVolume(supabase: Client, name: string, before: string): Promise<{ id: string; volumeKg: number; date: string } | null> {
  const { data: prev } = await supabase
    .from("workout_logs")
    .select("id, performed_on")
    .eq("name", name)
    .lt("started_at", before)
    .not("finished_at", "is", null)
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!prev) return null;
  const { data: sets } = await supabase.from("workout_sets").select("exercise_slug, weight_kg, reps, set_type").eq("workout_log_id", prev.id);
  const info = await getExerciseInfo(supabase, [...new Set((sets ?? []).map((s) => s.exercise_slug))]);
  const volumeKg = Math.round(
    (sets ?? [])
      .filter((s) => s.set_type !== "warmup")
      .reduce((t, s) => t + setVolumeKg(info(s.exercise_slug)?.trackingType ?? "weight_reps", { weightKg: numOrNull(s.weight_kg), reps: s.reps }), 0),
  );
  return { id: prev.id, volumeKg, date: prev.performed_on };
}

/** Exercises you logged most recently (newest first), for the top of the exercise picker. */
export async function getRecentExerciseSlugs(supabase: Client, limit = 10): Promise<string[]> {
  const { data } = await supabase.from("workout_sets").select("exercise_slug").order("created_at", { ascending: false }).limit(300);
  const out: string[] = [];
  for (const r of data ?? []) {
    if (!out.includes(r.exercise_slug)) out.push(r.exercise_slug);
    if (out.length >= limit) break;
  }
  return out;
}

export interface HistoryItem {
  id: string;
  name: string;
  performedOn: string;
  durationSeconds: number | null;
  setsDone: number;
  volumeKg: number;
  exercises: string[];
  /** Where you trained (Phase 16), if tagged. */
  place?: string | null;
}

/** Finished workouts performed between two dates (inclusive), newest first, with their totals. */
export async function getWorkoutsBetween(supabase: Client, from: string, to: string): Promise<HistoryItem[]> {
  const { data: logs } = await supabase
    .from("workout_logs")
    .select("id, name, performed_on, started_at, finished_at, duration_seconds, place")
    .not("finished_at", "is", null)
    .gte("performed_on", from)
    .lte("performed_on", to)
    .order("started_at", { ascending: false })
    .limit(200);
  if (!logs?.length) return [];
  const { data: sets } = await supabase
    .from("workout_sets")
    .select("workout_log_id, exercise_slug, weight_kg, reps, duration_seconds, distance_m, set_type, position")
    .in("workout_log_id", logs.map((l) => l.id))
    .order("position")
    .limit(5000);
  const info = await getExerciseInfo(supabase, [...new Set((sets ?? []).map((s) => s.exercise_slug))]);
  return logs.map((l) => {
    const mine = (sets ?? []).filter((s) => s.workout_log_id === l.id);
    const stats = liveStats(
      mine.map((s) => ({
        weightKg: numOrNull(s.weight_kg),
        reps: s.reps,
        durationSeconds: s.duration_seconds,
        distanceM: numOrNull(s.distance_m),
        setType: s.set_type as SetType,
        trackingType: info(s.exercise_slug)?.trackingType ?? "weight_reps",
      })),
    );
    const seconds = l.duration_seconds ?? (l.finished_at ? Math.round((Date.parse(l.finished_at) - Date.parse(l.started_at)) / 1000) : null);
    return {
      id: l.id,
      name: l.name,
      performedOn: l.performed_on,
      durationSeconds: seconds !== null && seconds > 0 && seconds < 86400 ? seconds : null,
      setsDone: stats.setsDone,
      volumeKg: stats.volumeKg,
      exercises: [...new Set(mine.map((s) => info(s.exercise_slug)?.name ?? s.exercise_slug))],
      place: l.place ?? null,
    };
  });
}

/** Supabase returns at most this many rows a request. */
const ROWS_PER_REQUEST = 1000;
/** Most place rows read when listing places (20 requests). */
const MAX_PLACE_ROWS = 20_000;
/** An Error carrying only the step and the database error code (safe for logFailure). */
const queryError = (step: string, code: string | undefined) => Object.assign(new Error(`${step} failed`), { code });

/**
 * Every distinct place on the user's finished workouts (RLS-scoped), newest first, exact spelling (Phase 17). Reads the
 * place column only, a page of 1,000 rows at a time.
 */
export async function getWorkoutPlaces(supabase: Client): Promise<string[]> {
  const rows: { place: string | null }[] = [];
  for (let from = 0; from < MAX_PLACE_ROWS; from += ROWS_PER_REQUEST) {
    const { data, error } = await supabase
      .from("workout_logs")
      .select("place")
      .not("finished_at", "is", null)
      .not("place", "is", null)
      .order("started_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, from + ROWS_PER_REQUEST - 1);
    if (error) throw queryError("places", error.code);
    rows.push(...(data ?? []));
    if (!data || data.length < ROWS_PER_REQUEST) break;
  }
  return distinctPlaces(rows);
}

/**
 * One page of finished workouts at a place across all history (Phase 17): exact match on the trimmed place, newest
 * first, `PLACE_PAGE_SIZE` a page from `offset`. RLS keeps it to the signed-in user's rows.
 */
export async function getWorkoutsAtPlace(supabase: Client, place: string, offset = 0): Promise<{ items: HistoryItem[]; hasMore: boolean }> {
  const exact = normalizePlace(place);
  if (!exact) return { items: [], hasMore: false };
  const { data: logs, error } = await supabase
    .from("workout_logs")
    .select("id, name, performed_on, started_at, finished_at, duration_seconds, place")
    .not("finished_at", "is", null)
    .eq("place", exact)
    .order("started_at", { ascending: false })
    .order("id", { ascending: false })
    .range(offset, offset + PLACE_PAGE_SIZE); // one extra row says whether there is another page
  if (error) throw queryError("workoutsAtPlace", error.code);
  const page = takePage(logs ?? []);
  if (!page.items.length) return { items: [], hasMore: false };
  const ids = page.items.map((l) => l.id);
  type SetRow = Pick<Tables<"workout_sets">, "workout_log_id" | "exercise_slug" | "weight_kg" | "reps" | "duration_seconds" | "distance_m" | "set_type" | "position">;
  const sets: SetRow[] = [];
  // 30 workouts can hold more than 1,000 sets, so read them page by page or the totals come out low.
  for (let from = 0; ; from += ROWS_PER_REQUEST) {
    const { data, error: setsError } = await supabase
      .from("workout_sets")
      .select("workout_log_id, exercise_slug, weight_kg, reps, duration_seconds, distance_m, set_type, position")
      .in("workout_log_id", ids)
      .order("workout_log_id")
      .order("position")
      .order("set_number")
      .order("id")
      .range(from, from + ROWS_PER_REQUEST - 1);
    if (setsError) throw queryError("workoutsAtPlace.sets", setsError.code);
    sets.push(...(data ?? []));
    if (!data || data.length < ROWS_PER_REQUEST) break;
  }
  const info = await getExerciseInfo(supabase, [...new Set(sets.map((s) => s.exercise_slug))]);
  const items = page.items.map((l): HistoryItem => {
    const mine = sets.filter((s) => s.workout_log_id === l.id);
    const stats = liveStats(
      mine.map((s) => ({
        weightKg: numOrNull(s.weight_kg),
        reps: s.reps,
        durationSeconds: s.duration_seconds,
        distanceM: numOrNull(s.distance_m),
        setType: s.set_type as SetType,
        trackingType: info(s.exercise_slug)?.trackingType ?? "weight_reps",
      })),
    );
    const seconds = l.duration_seconds ?? (l.finished_at ? Math.round((Date.parse(l.finished_at) - Date.parse(l.started_at)) / 1000) : null);
    return {
      id: l.id,
      name: l.name,
      performedOn: l.performed_on,
      durationSeconds: seconds !== null && seconds > 0 && seconds < 86400 ? seconds : null,
      setsDone: stats.setsDone,
      volumeKg: stats.volumeKg,
      exercises: [...new Set(mine.map((s) => info(s.exercise_slug)?.name ?? s.exercise_slug))],
      place: l.place ?? null,
    };
  });
  return { items, hasMore: page.hasMore };
}
