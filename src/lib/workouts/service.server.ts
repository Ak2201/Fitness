import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { logFailure } from "@/lib/log";
import { isDeloadWeek, type ProgressionRule } from "@/lib/training/progression";
import { swapAvoidedPlanned } from "@/lib/training/avoidSwap";
import { withFinisherTarget } from "@/lib/training/quick";
import { getUnits } from "@/lib/units/queries";
import { checkSetValues, type saveSetSchema, type finishWorkoutSchema } from "@/lib/validation/workout";
import type { Database } from "@/types/database";
import type { z } from "zod";
import { plannerInputs, rowsFor } from "./begin.server";
import { getExerciseHistory, getExerciseInfo, getOpenWorkout, getWorkoutWithSets } from "./queries";
import { markRecords, RECORD_LABELS, type RecordKind } from "./records";
import { getRoutine } from "./routineQueries";
import { getWorkoutSettings } from "./settingsQueries";
import { routineToWorkout, type RoutineWorkoutRow } from "./routines";
import type { PlannedExercise, WorkoutExerciseRow } from "./start";
import { setVolumeKg } from "./tracking";
import { buildLoggerExercises, parseTargets } from "./viewModel";
import { programWeekNumber } from "./week";

/**
 * Workout operations shared by the web app's server actions (cookie session) and the Apple Watch routes
 * (the watch's own session). Every query runs through the caller's Supabase client, so RLS applies.
 * Targets and other derived numbers are always decided here, never taken from the client.
 */
type Client = SupabaseClient<Database>;
export interface WorkoutCtx {
  supabase: Client;
  userId: string;
  /** The user's local date (YYYY-MM-DD). */
  today: string;
}

/**
 * Where a workout was started. "watch" only for the watch app (it saves the workout to Apple Health itself), so the
 * FitPlan Sync Shortcut doesn't save it again; everything else is "web" (the column default).
 */
export type LoggedFrom = "web" | "watch";

/**
 * "quick" (Phase 19): exercises the server just built with buildQuickWorkout from validated choices (never sent by the
 * client). No session and no routine, so the plan queue is untouched.
 */
export type StartRequest =
  | { kind: "session"; id: string }
  | { kind: "routine"; id: string }
  | { kind: "empty" }
  | { kind: "quick"; name: string; planned: readonly PlannedExercise[]; finisher: { slug: string; minutes: number } | null };
export type StartResult = { ok: true; id: string; resumed: boolean } | { ok: false; error: string };
export type Result = { ok: true; id?: string } | { ok: false; error: string; fieldErrors?: Record<string, string> };

const NOT_FOUND = "That workout isn't available any more.";

/** Opens a new workout row; if another device started one a moment ago, returns that one instead. */
async function insertWorkoutRow(
  ctx: WorkoutCtx,
  values: { session_id: string | null; name: string; is_deload: boolean; routine_id?: string | null },
  from?: LoggedFrom,
): Promise<StartResult> {
  const { data, error } = await ctx.supabase
    .from("workout_logs")
    .insert({ ...values, performed_on: ctx.today, ...(from === "watch" ? { logged_from: "watch" as const } : {}) })
    .select("id")
    .single();
  if (error?.code === "23505") {
    const again = await getOpenWorkout(ctx.supabase);
    if (again) return { ok: true, id: again.id, resumed: true };
  }
  if (error || !data) {
    logFailure("workout", "start", { code: error?.code });
    return { ok: false, error: "Couldn't start the workout. Please try again." };
  }
  return { ok: true, id: data.id, resumed: false };
}

async function saveExerciseRows(ctx: WorkoutCtx, workoutId: string, rows: readonly (WorkoutExerciseRow | RoutineWorkoutRow)[]) {
  if (rows.length === 0) return;
  const { error } = await ctx.supabase
    .from("workout_exercises")
    .insert(rows.map((r) => ({ ...r, workout_log_id: workoutId, targets: r.targets as never })));
  if (error) logFailure("workout", "exercises insert", { code: error.code });
}

/**
 * Starts a workout from a plan session, a routine, or empty; or returns the one already in progress
 * (`resumed`). Each set's target is worked out now from history and stored with the workout.
 */
export async function startWorkoutFor(ctx: WorkoutCtx, req: StartRequest, from?: LoggedFrom): Promise<StartResult> {
  const open = await getOpenWorkout(ctx.supabase);
  if (open) return { ok: true, id: open.id, resumed: true };
  const { supabase, userId } = ctx;

  if (req.kind === "empty") return insertWorkoutRow(ctx, { session_id: null, name: "Workout", is_deload: false }, from);

  if (req.kind === "quick") {
    if (req.planned.length === 0) return { ok: false, error: "Nothing fits those choices. Try another focus or place." };
    // Targets from overload history with the default rule, like an exercise added to an empty workout.
    const rows = withFinisherTarget(await rowsFor(supabase, userId, req.planned, null, false, null), req.finisher);
    const started = await insertWorkoutRow(ctx, { session_id: null, routine_id: null, name: req.name.slice(0, 40), is_deload: false }, from);
    if (started.ok && !started.resumed) await saveExerciseRows(ctx, started.id, rows);
    return started;
  }

  if (req.kind === "routine") {
    const routine = await getRoutine(supabase, req.id);
    if (!routine || routine.exercises.length === 0) return { ok: false, error: "That routine has no exercises." };
    const inputs = await plannerInputs(supabase, userId, routine.exercises.map((e) => e.exerciseSlug), null);
    const rows = routineToWorkout({ exercises: routine.exercises, ...inputs });
    const started = await insertWorkoutRow(ctx, { session_id: null, routine_id: routine.id, name: routine.name.slice(0, 40), is_deload: false }, from);
    if (started.ok && !started.resumed) await saveExerciseRows(ctx, started.id, rows);
    return started;
  }

  const { data: session } = await supabase.from("program_sessions").select("*").eq("id", req.id).maybeSingle();
  if (!session || session.kind !== "lifting") return { ok: false, error: "That session isn't in your plan any more." };
  const [{ data: program }, { data: planned }, settings] = await Promise.all([
    supabase.from("workout_programs").select("created_at, deload_every_weeks, progression").eq("id", session.program_id).maybeSingle(),
    supabase.from("program_exercises").select("exercise_slug, position, sets, rep_min, rep_max, rest_seconds").eq("session_id", session.id).order("position"),
    getWorkoutSettings(supabase, userId),
  ]);
  const week = program ? programWeekNumber(program.created_at.slice(0, 10), ctx.today) : 1;
  const isDeload = program ? isDeloadWeek(week, program.deload_every_weeks) : false;
  const rule = (program?.progression as unknown as ProgressionRule | undefined) ?? null;
  // Phase 17: exercises on the avoid list are swapped now, before targets are planned (plan sessions only).
  const swapped = swapAvoidedPlanned(planned ?? [], settings.avoidExercises).planned;
  const rows = await rowsFor(supabase, userId, swapped, rule, isDeload, null);
  const started = await insertWorkoutRow(ctx, { session_id: session.id, name: session.name, is_deload: isDeload }, from);
  if (started.ok && !started.resumed) await saveExerciseRows(ctx, started.id, rows);
  return started;
}

/**
 * Saves one set (insert, or update if that set number was already saved: replaying it is harmless).
 * Required values follow the exercise's tracking type; the target is copied from the stored targets.
 */
export async function saveSetFor(ctx: Pick<WorkoutCtx, "supabase" | "userId">, v: z.infer<typeof saveSetSchema>): Promise<Result> {
  const { supabase, userId } = ctx;
  const [{ data: listed }, info] = await Promise.all([
    supabase.from("workout_exercises").select("rep_min, rep_max, targets").eq("workout_log_id", v.workoutId).eq("exercise_slug", v.exerciseSlug).maybeSingle(),
    getExerciseInfo(supabase, [v.exerciseSlug]),
  ]);
  const checked = checkSetValues(info(v.exerciseSlug)?.trackingType ?? "weight_reps", v);
  if (!checked.ok) return { ok: false, error: Object.values(checked.fieldErrors)[0], fieldErrors: checked.fieldErrors };
  const values = checked.values;
  const target = listed ? parseTargets(listed.targets).find((t) => t.setNumber === v.setNumber) : undefined;
  const t = v.setType !== "warmup" ? target : undefined;

  const { data, error } = await supabase
    .from("workout_sets")
    .upsert(
      {
        user_id: userId,
        workout_log_id: v.workoutId,
        exercise_slug: v.exerciseSlug,
        position: v.position,
        set_number: v.setNumber,
        weight_kg: values.weightKg,
        reps: values.reps,
        duration_seconds: values.durationSeconds,
        distance_m: values.distanceM,
        rpe: v.rpe,
        set_type: v.setType,
        target_rep_min: listed?.rep_min ?? null,
        target_rep_max: listed?.rep_max ?? null,
        target_weight_kg: t?.weightKg ?? null,
        target_reps: t?.reps ?? null,
        target_duration_seconds: t?.durationSeconds ?? null,
        target_distance_m: t?.distanceM ?? null,
      },
      { onConflict: "workout_log_id,exercise_slug,set_number" },
    )
    .select("id")
    .single();
  if (error || !data) {
    logFailure("workout", "saveSet", { code: error?.code });
    return { ok: false, error: "Couldn't save that. Please try again." };
  }
  return { ok: true, id: data.id };
}

/** Deletes one set by its id (RLS: only your own). */
export async function deleteSetFor(supabase: Client, id: string): Promise<Result> {
  const { error } = await supabase.from("workout_sets").delete().eq("id", id);
  if (error) {
    logFailure("workout", "deleteSet", { code: error.code });
    return { ok: false, error: "Couldn't save that. Please try again." };
  }
  return { ok: true };
}

/** Deletes a logged set identified by its workout, exercise and set number (what the watch knows offline). */
export async function deleteSetByNumber(supabase: Client, workoutId: string, exerciseSlug: string, setNumber: number): Promise<Result> {
  const { error } = await supabase.from("workout_sets").delete().eq("workout_log_id", workoutId).eq("exercise_slug", exerciseSlug).eq("set_number", setNumber);
  if (error) {
    logFailure("workout", "deleteSet", { code: error.code });
    return { ok: false, error: "Couldn't save that. Please try again." };
  }
  return { ok: true };
}

/** Finishes an open workout (needs at least one logged set). The duration is worked out here. */
export async function finishWorkoutFor(supabase: Client, input: z.infer<typeof finishWorkoutSchema>, now = new Date()): Promise<Result> {
  const { count } = await supabase.from("workout_sets").select("id", { count: "exact", head: true }).eq("workout_log_id", input.workoutId);
  if (!count) return { ok: false, error: "Log at least one set, or discard this workout." };

  const { data: workout } = await supabase.from("workout_logs").select("started_at, finished_at").eq("id", input.workoutId).maybeSingle();
  if (!workout) return { ok: false, error: NOT_FOUND };
  if (workout.finished_at) return { ok: true, id: input.workoutId };
  const duration = Math.round((now.getTime() - Date.parse(workout.started_at)) / 1000);

  const { error } = await supabase
    .from("workout_logs")
    .update({
      finished_at: now.toISOString(),
      notes: input.notes || null,
      ...(input.name ? { name: input.name } : {}),
      ...(input.place !== undefined ? { place: input.place } : {}), // Phase 16: where you trained
      duration_seconds: duration >= 0 && duration <= 86400 ? duration : null,
    })
    .eq("id", input.workoutId)
    .is("finished_at", null);
  if (error) {
    logFailure("workout", "finishWorkout", { code: error.code });
    return { ok: false, error: "Couldn't save that. Please try again." };
  }
  return { ok: true, id: input.workoutId };
}

export async function discardWorkoutFor(supabase: Client, id: string): Promise<Result> {
  const { error } = await supabase.from("workout_logs").delete().eq("id", id);
  if (error) {
    logFailure("workout", "discardWorkout", { code: error.code });
    return { ok: false, error: "Couldn't save that. Please try again." };
  }
  return { ok: true };
}

/** A workout with everything the logger shows: exercises with targets, previous sets, bests and saved sets. */
export async function loadWorkout(ctx: Pick<WorkoutCtx, "supabase" | "userId">, id: string) {
  const { supabase, userId } = ctx;
  const data = await getWorkoutWithSets(supabase, id);
  if (!data) return null;
  const [{ data: rows }, units] = await Promise.all([
    supabase.from("workout_exercises").select("*").eq("workout_log_id", id).order("position").order("id"),
    getUnits(supabase, userId),
  ]);
  const slugs = [...new Set([...(rows ?? []).map((r) => r.exercise_slug), ...data.sets.map((s) => s.exercise_slug)])];
  const [{ history, bests }, info] = await Promise.all([getExerciseHistory(supabase, slugs, id), getExerciseInfo(supabase, slugs)]);
  const exercises = buildLoggerExercises({ rows: rows ?? [], saved: data.sets, history, bests, info });
  return { workout: data.workout, exercises, units };
}

export interface FinishedSummary {
  name: string;
  durationSeconds: number | null;
  sets: number;
  volumeKg: number;
  records: { exercise: string; label: string }[];
}

/** Totals for a finished workout, with records judged against all earlier workouts. */
export async function summaryFor(ctx: Pick<WorkoutCtx, "supabase" | "userId">, id: string): Promise<FinishedSummary | null> {
  const loaded = await loadWorkout(ctx, id);
  if (!loaded) return null;
  let sets = 0;
  let volumeKg = 0;
  const records: FinishedSummary["records"] = [];
  for (const ex of loaded.exercises) {
    const done = ex.saved.map((s) => ({ weightKg: s.weight_kg, reps: s.reps, durationSeconds: s.duration_seconds, distanceM: s.distance_m, setType: s.set_type }));
    sets += done.filter((s) => s.setType !== "warmup").length;
    volumeKg += done.filter((s) => s.setType !== "warmup").reduce((t, s) => t + setVolumeKg(ex.trackingType, s), 0);
    const kinds = new Set<RecordKind>(markRecords(done, ex.bests ?? undefined, ex.trackingType).flat());
    for (const k of kinds) records.push({ exercise: ex.name, label: RECORD_LABELS[k] });
  }
  return { name: loaded.workout.name, durationSeconds: loaded.workout.duration_seconds, sets, volumeKg: Math.round(volumeKg), records };
}
