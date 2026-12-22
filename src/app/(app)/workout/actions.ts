"use server";

import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireUser } from "@/lib/auth/session";
import { logFailure } from "@/lib/log";
import { getUserToday } from "@/lib/time/server";
import { scheduleStravaAutoUpload } from "@/lib/strava/after.server";
import { customSlug, patternForMuscle } from "@/lib/workouts/custom";
import { insertWorkout, rowsFor, saveRows } from "@/lib/workouts/begin.server";
import { deleteSetFor, discardWorkoutFor, finishWorkoutFor, saveSetFor, startWorkoutFor } from "@/lib/workouts/service.server";
import { getExerciseInfo, getOpenWorkout } from "@/lib/workouts/queries";
import { adHocPlanned, type PlannedExercise } from "@/lib/workouts/start";
import { parseTargets } from "@/lib/workouts/viewModel";
import { isSameSet } from "@/lib/workouts/reorder";
import { prependWarmups, warmupSets, type WarmupSet } from "@/lib/workouts/warmup";
import { getUnits } from "@/lib/units/queries";
import { addedExerciseRest } from "@/lib/workouts/liveLogger";
import { getWorkoutSettings } from "@/lib/workouts/settingsQueries";
import { clearRestAlert } from "@/lib/rest-alerts/store.server"; // Phase 16: rest-over push
import { planSuperset, ungroupOrder } from "@/lib/workouts/supersets";
import { pinNoteSchema, restTimesSchema, supersetWithSchema } from "@/lib/validation/liveWorkout";
import {
  addExerciseSchema,
  customExerciseSchema,
  exerciseNoteSchema,
  finishWorkoutSchema,
  idSchema,
  moveExerciseSchema,
  reorderExercisesSchema,
  replaceExerciseSchema,
  saveSetSchema,
  startWorkoutSchema,
  supersetSchema,
  warmupSchema,
} from "@/lib/validation/workout";
import type { Database } from "@/types/database";

type Client = SupabaseClient<Database>;
export type ActionResult = { ok: true; id?: string } | { ok: false; error: string; fieldErrors?: Record<string, string> };

function invalid(issues: { path: PropertyKey[]; message: string }[]): ActionResult {
  const fieldErrors: Record<string, string> = {};
  for (const i of issues) fieldErrors[String(i.path[0] ?? "form")] ??= i.message;
  return { ok: false, error: Object.values(fieldErrors)[0] ?? "Please check your input.", fieldErrors };
}

function failed(step: string, code: string | undefined): ActionResult {
  logFailure("workout", step, { code });
  return { ok: false, error: "Couldn't save that. Please try again." };
}

/**
 * Starts a workout from a program session (or reopens the one already in progress). Each exercise's
 * set targets are worked out now from history (progressive overload) and stored with the workout.
 */
export async function startWorkout(formData: FormData): Promise<void> {
  const parsed = startWorkoutSchema.safeParse({ sessionId: formData.get("sessionId") });
  if (!parsed.success) redirect("/workout");
  const { supabase, userId } = await requireUser();
  const started = await startWorkoutFor({ supabase, userId, today: await getUserToday() }, { kind: "session", id: parsed.data.sessionId });
  redirect(started.ok ? `/workout/log/${started.id}` : "/workout");
}

/** Starts a blank workout; add exercises as you go. */
export async function startEmptyWorkout(): Promise<void> {
  const { supabase, userId } = await requireUser();
  const started = await startWorkoutFor({ supabase, userId, today: await getUserToday() }, { kind: "empty" });
  redirect(started.ok ? `/workout/log/${started.id}` : "/workout");
}

/** Starts a new workout with the same exercises as a finished one (targets recalculated for today). */
export async function repeatWorkout(formData: FormData): Promise<void> {
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) redirect("/workout");
  const { supabase, userId } = await requireUser();
  const open = await getOpenWorkout(supabase);
  if (open) redirect(`/workout/log/${open.id}`);

  const { data: source } = await supabase.from("workout_logs").select("id, name, session_id").eq("id", parsed.data.id).maybeSingle();
  if (!source) redirect("/workout");
  const [{ data: listed }, { data: sets }] = await Promise.all([
    supabase.from("workout_exercises").select("exercise_slug, position, target_sets, rep_min, rep_max, rest_seconds").eq("workout_log_id", source.id).order("position"),
    supabase.from("workout_sets").select("exercise_slug, set_type").eq("workout_log_id", source.id).order("position"),
  ]);
  const info = await getExerciseInfo(supabase, [...new Set((sets ?? []).map((s) => s.exercise_slug))]);
  let planned: PlannedExercise[] = (listed ?? []).map((e) => ({
    exercise_slug: e.exercise_slug,
    position: e.position,
    sets: e.target_sets,
    rep_min: e.rep_min ?? 8,
    rep_max: e.rep_max ?? 12,
    rest_seconds: e.rest_seconds,
  }));
  if (planned.length === 0) {
    const slugs = [...new Set((sets ?? []).map((s) => s.exercise_slug))];
    planned = slugs.map((slug, i) => ({
      ...adHocPlanned(slug, i + 1, info(slug)),
      sets: Math.max(1, (sets ?? []).filter((s) => s.exercise_slug === slug && s.set_type !== "warmup").length),
    }));
  }
  const rows = await rowsFor(supabase, userId, planned, null, false, null);
  const id = await insertWorkout(supabase, { session_id: source.session_id, name: source.name, is_deload: false });
  await saveRows(supabase, id, rows);
  redirect(`/workout/log/${id}`);
}

/**
 * Saves one set immediately (insert, or update if that set number was already saved). Which values are
 * required follows the exercise's tracking type (checked here, and again by the database). The target
 * the set was given is copied from the workout's stored targets on the server, never from the client.
 * Weights arrive in kg and distances in metres whatever units the screen shows.
 */
export async function saveSet(input: unknown): Promise<ActionResult> {
  const parsed = saveSetSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { supabase, userId } = await requireUser();
  return saveSetFor({ supabase, userId }, parsed.data);
}

export async function deleteSet(input: unknown): Promise<ActionResult> {
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { supabase } = await requireUser();
  return deleteSetFor(supabase, parsed.data.id);
}

export async function finishWorkout(input: unknown): Promise<ActionResult> {
  const parsed = finishWorkoutSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { supabase, userId } = await requireUser();
  const done = await finishWorkoutFor(supabase, parsed.data);
  if (!done.ok) return done;
  // Strava (Phase 16): with auto-upload on, send it after the response (fire and forget; failures are only logged).
  await scheduleStravaAutoUpload(supabase, userId, parsed.data.workoutId);
  // Phase 16: no rest-over push after the workout is finished (never fails the finish).
  await clearRestAlert(supabase, userId);
  redirect(`/workout/history/${parsed.data.workoutId}?done=1`);
}

export async function discardWorkout(input: unknown): Promise<ActionResult> {
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { supabase, userId } = await requireUser();
  const done = await discardWorkoutFor(supabase, parsed.data.id);
  if (!done.ok) return done;
  // Phase 16: no rest-over push after the workout is discarded (never fails the discard).
  await clearRestAlert(supabase, userId);
  redirect("/workout");
}

// ---------------------------------------------------------------------------------------------
// Editing the exercise list during a workout
// ---------------------------------------------------------------------------------------------

async function listFor(supabase: Client, workoutId: string) {
  const { data } = await supabase
    .from("workout_exercises")
    .select("id, position, exercise_slug, superset_group")
    .eq("workout_log_id", workoutId)
    .order("position")
    .order("id");
  return data ?? [];
}

export async function addExercise(input: unknown): Promise<ActionResult> {
  const parsed = addExerciseSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { supabase, userId } = await requireUser();
  const list = await listFor(supabase, parsed.data.workoutId);
  if (list.some((e) => e.exercise_slug === parsed.data.exerciseSlug)) return { ok: false, error: "That exercise is already in this workout." };
  if (list.length >= 30) return { ok: false, error: "That's the most exercises one workout can hold." };

  const [info, settings] = await Promise.all([getExerciseInfo(supabase, [parsed.data.exerciseSlug]), getWorkoutSettings(supabase, userId)]);
  const position = Math.max(0, ...list.map((e) => e.position)) + 1;
  const ex = info(parsed.data.exerciseSlug);
  // Rest from Workout settings (a rest remembered for this exercise still wins, in rowsFor).
  const planned = { ...adHocPlanned(parsed.data.exerciseSlug, position, ex), rest_seconds: addedExerciseRest(ex?.trackingType ?? "weight_reps", settings) };
  const [row] = await rowsFor(supabase, userId, [planned], null, false, parsed.data.workoutId);
  const { data, error } = await supabase
    .from("workout_exercises")
    .insert({ ...row, workout_log_id: parsed.data.workoutId, targets: row.targets as never })
    .select("id")
    .single();
  if (error || !data) return failed("addExercise", error?.code);
  return { ok: true, id: data.id };
}

/** Removes an exercise and any sets logged for it in this workout. */
export async function removeExercise(input: unknown): Promise<ActionResult> {
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { supabase } = await requireUser();
  const { data: row } = await supabase.from("workout_exercises").select("workout_log_id, exercise_slug").eq("id", parsed.data.id).maybeSingle();
  if (!row) return { ok: false, error: "That exercise is no longer in this workout." };
  const sets = await supabase.from("workout_sets").delete().eq("workout_log_id", row.workout_log_id).eq("exercise_slug", row.exercise_slug);
  if (sets.error) return failed("removeExercise.sets", sets.error.code);
  const { error } = await supabase.from("workout_exercises").delete().eq("id", parsed.data.id);
  return error ? failed("removeExercise", error.code) : { ok: true };
}

/**
 * Swaps an exercise for another; targets are recalculated. In a live workout only before any set is
 * logged for it. When editing a finished workout, logged sets move to the new exercise if both are
 * measured the same way (weight × reps, time, …), so a mislabelled exercise can be corrected.
 */
export async function replaceExercise(input: unknown): Promise<ActionResult> {
  const parsed = replaceExerciseSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { supabase, userId } = await requireUser();
  const { data: row } = await supabase.from("workout_exercises").select("*").eq("id", parsed.data.id).maybeSingle();
  if (!row) return { ok: false, error: "That exercise is no longer in this workout." };
  const { count } = await supabase
    .from("workout_sets")
    .select("id", { count: "exact", head: true })
    .eq("workout_log_id", row.workout_log_id)
    .eq("exercise_slug", row.exercise_slug);
  if (count) {
    const [{ data: workout }, info] = await Promise.all([
      supabase.from("workout_logs").select("finished_at").eq("id", row.workout_log_id).maybeSingle(),
      getExerciseInfo(supabase, [row.exercise_slug, parsed.data.exerciseSlug]),
    ]);
    if (!workout?.finished_at) return { ok: false, error: "Remove the logged sets first, or add the new exercise instead." };
    const typeOf = (slug: string) => info(slug)?.trackingType ?? "weight_reps";
    if (typeOf(row.exercise_slug) !== typeOf(parsed.data.exerciseSlug)) {
      return { ok: false, error: "Pick an exercise measured the same way, or remove the logged sets first." };
    }
  }
  const list = await listFor(supabase, row.workout_log_id);
  if (list.some((e) => e.exercise_slug === parsed.data.exerciseSlug)) return { ok: false, error: "That exercise is already in this workout." };
  if (count) {
    const moved = await supabase
      .from("workout_sets")
      .update({ exercise_slug: parsed.data.exerciseSlug })
      .eq("workout_log_id", row.workout_log_id)
      .eq("exercise_slug", row.exercise_slug);
    if (moved.error) return failed("replaceExercise.sets", moved.error.code);
  }

  const [next] = await rowsFor(
    supabase,
    userId,
    [{ exercise_slug: parsed.data.exerciseSlug, position: row.position, sets: row.target_sets, rep_min: row.rep_min ?? 8, rep_max: row.rep_max ?? 12, rest_seconds: row.rest_seconds }],
    null,
    false,
    row.workout_log_id,
  );
  const { error } = await supabase
    .from("workout_exercises")
    .update({ ...next, targets: next.targets as never, notes: null })
    .eq("id", row.id);
  if (error && count) {
    // Put the sets back with the exercise they were logged under.
    await supabase
      .from("workout_sets")
      .update({ exercise_slug: row.exercise_slug })
      .eq("workout_log_id", row.workout_log_id)
      .eq("exercise_slug", parsed.data.exerciseSlug);
  }
  return error ? failed("replaceExercise", error.code) : { ok: true };
}

export async function moveExercise(input: unknown): Promise<ActionResult> {
  const parsed = moveExerciseSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { supabase } = await requireUser();
  const { data: row } = await supabase.from("workout_exercises").select("workout_log_id").eq("id", parsed.data.id).maybeSingle();
  if (!row) return { ok: false, error: "That exercise is no longer in this workout." };
  const list = await listFor(supabase, row.workout_log_id);
  const i = list.findIndex((e) => e.id === parsed.data.id);
  const j = parsed.data.direction === "up" ? i - 1 : i + 1;
  if (i === -1 || j < 0 || j >= list.length) return { ok: true };
  // Renumber 1..n with the two swapped, so positions stay tidy.
  const order = [...list];
  [order[i], order[j]] = [order[j], order[i]];
  const results = await Promise.all(
    order.map((e, k) => (e.position === k + 1 ? null : supabase.from("workout_exercises").update({ position: k + 1 }).eq("id", e.id))),
  );
  const err = results.find((r) => r?.error)?.error;
  return err ? failed("moveExercise", err.code) : { ok: true };
}

/** Puts the workout's exercises in the given order (drag to reorder); the ids must be exactly the workout's exercises. */
export async function reorderExercises(input: unknown): Promise<ActionResult> {
  const parsed = reorderExercisesSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { supabase } = await requireUser();
  const list = await listFor(supabase, parsed.data.workoutId);
  if (!isSameSet(list.map((e) => e.id), parsed.data.ids)) return { ok: false, error: "The exercise list changed. Please try again." };
  const position = new Map(list.map((e) => [e.id, e.position]));
  const results = await Promise.all(
    parsed.data.ids.map((id, k) => (position.get(id) === k + 1 ? null : supabase.from("workout_exercises").update({ position: k + 1 }).eq("id", id))),
  );
  const err = results.find((r) => r?.error)?.error;
  return err ? failed("reorderExercises", err.code) : { ok: true };
}

export type WarmupResult = { ok: true; sets: WarmupSet[] } | { ok: false; error: string };

/**
 * Adds warm-up sets in front of an exercise in a live workout, worked out here from the working weight
 * (bar, 40%, 60%, 80%, rounded to loadable weights in the user's unit). Only before any set of that
 * exercise is logged, so set numbers can move without touching saved sets; planned targets move with them.
 */
export async function addWarmupSets(input: unknown): Promise<WarmupResult> {
  const parsed = warmupSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check your input." };
  const { supabase, userId } = await requireUser();
  const { data: row } = await supabase.from("workout_exercises").select("id, workout_log_id, exercise_slug, target_sets, targets").eq("id", parsed.data.id).maybeSingle();
  if (!row) return { ok: false, error: "That exercise is no longer in this workout." };
  const [{ data: workout }, { count }, info, units, settings] = await Promise.all([
    supabase.from("workout_logs").select("finished_at").eq("id", row.workout_log_id).maybeSingle(),
    supabase.from("workout_sets").select("id", { count: "exact", head: true }).eq("workout_log_id", row.workout_log_id).eq("exercise_slug", row.exercise_slug),
    getExerciseInfo(supabase, [row.exercise_slug]),
    getUnits(supabase, userId),
    getWorkoutSettings(supabase, userId),
  ]);
  if (!workout || workout.finished_at) return { ok: false, error: "Warm-ups can only be added during a workout." };
  if ((count ?? 0) > 0) return { ok: false, error: "Add warm-ups before logging sets for this exercise." };
  const ex = info(row.exercise_slug);
  if (!ex || ex.trackingType !== "weight_reps") return { ok: false, error: "Warm-ups are for exercises with weight and reps." };
  // The user's own warm-up steps, plates and bars (More → Workout settings); recomputed here, never taken from the client.
  const sets = warmupSets(parsed.data.workingKg, {
    unit: units.weight,
    equipment: ex.equipment,
    steps: settings.warmupSteps,
    plates: settings.plates[units.weight],
    bars: settings.bars[units.weight],
  });
  if (sets.length === 0) return { ok: false, error: "That weight is too light to need warm-up sets." };
  const next = prependWarmups(parseTargets(row.targets), row.target_sets, sets);
  if (!next) return { ok: false, error: "That would be more than 20 sets for this exercise." };
  const { error } = await supabase
    .from("workout_exercises")
    .update({ targets: next.targets as never, target_sets: next.targetSets })
    .eq("id", row.id);
  return error ? (failed("addWarmupSets", error.code) as { ok: false; error: string }) : { ok: true, sets };
}

/** join=true groups this exercise with the next one into a superset; false takes it out of its group. */
export async function setSuperset(input: unknown): Promise<ActionResult> {
  const parsed = supersetSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { supabase } = await requireUser();
  const { data: row } = await supabase.from("workout_exercises").select("workout_log_id").eq("id", parsed.data.id).maybeSingle();
  if (!row) return { ok: false, error: "That exercise is no longer in this workout." };
  const list = await listFor(supabase, row.workout_log_id);
  const i = list.findIndex((e) => e.id === parsed.data.id);
  const me = list[i];

  if (!parsed.data.join) {
    const group = me.superset_group;
    await supabase.from("workout_exercises").update({ superset_group: null }).eq("id", me.id);
    const left = list.filter((e) => e.id !== me.id && e.superset_group === group);
    if (group !== null && left.length === 1) await supabase.from("workout_exercises").update({ superset_group: null }).eq("id", left[0].id);
    // Taken from the middle of a superset: move it after the group so the others stay together.
    const order = ungroupOrder(list.map((e) => ({ id: e.id, group: e.superset_group })), me.id);
    if (order) {
      const position = new Map(list.map((e) => [e.id, e.position]));
      await Promise.all(order.map((id, k) => (position.get(id) === k + 1 ? null : supabase.from("workout_exercises").update({ position: k + 1 }).eq("id", id))));
    }
    return { ok: true };
  }
  const next = list[i + 1];
  if (!next) return { ok: false, error: "Add another exercise below this one to make a superset." };
  const group = me.superset_group ?? next.superset_group ?? Math.max(0, ...list.map((e) => e.superset_group ?? 0)) + 1;
  if (group > 15) return { ok: false, error: "That's the most supersets one workout can hold." };
  const { error } = await supabase.from("workout_exercises").update({ superset_group: group }).in("id", [me.id, next.id]);
  return error ? failed("setSuperset", error.code) : { ok: true };
}

export async function updateExerciseNote(input: unknown): Promise<ActionResult> {
  const parsed = exerciseNoteSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { supabase } = await requireUser();
  const { error } = await supabase.from("workout_exercises").update({ notes: parsed.data.notes || null }).eq("id", parsed.data.id);
  return error ? failed("updateExerciseNote", error.code) : { ok: true };
}

/**
 * Changes the rest time for an exercise in this workout, and optionally the rest after its warm-up sets (null = Off,
 * the same as the normal rest; left out = unchanged); remember=true keeps them for future workouts.
 */
export async function setRestTime(input: unknown): Promise<ActionResult> {
  const parsed = restTimesSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { supabase, userId } = await requireUser();
  const { restSeconds, warmupRestSeconds } = parsed.data;
  const warmup = warmupRestSeconds === undefined ? {} : { warmup_rest_seconds: warmupRestSeconds };
  const { data: row, error } = await supabase
    .from("workout_exercises")
    .update({ rest_seconds: restSeconds, ...warmup })
    .eq("id", parsed.data.id)
    .select("exercise_slug")
    .single();
  if (error || !row) return failed("setRestTime", error?.code);
  if (parsed.data.remember) {
    const pref = await supabase
      .from("exercise_prefs")
      .upsert({ user_id: userId, exercise_slug: row.exercise_slug, rest_seconds: restSeconds, ...warmup }, { onConflict: "user_id,exercise_slug" });
    if (pref.error) return failed("setRestTime.pref", pref.error.code);
  }
  return { ok: true };
}

/**
 * Supersets an exercise with any others in the same workout (not only the next one). Members are moved next to each
 * other (planSuperset decides the order and groups); groups left with one exercise are undone.
 */
export async function supersetWith(input: unknown): Promise<ActionResult> {
  const parsed = supersetWithSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { supabase } = await requireUser();
  const { data: row } = await supabase.from("workout_exercises").select("workout_log_id").eq("id", parsed.data.id).maybeSingle();
  if (!row) return { ok: false, error: "That exercise is no longer in this workout." };
  const list = await listFor(supabase, row.workout_log_id);
  const plan = planSuperset(
    list.map((e) => ({ id: e.id, group: e.superset_group })),
    parsed.data.id,
    parsed.data.withIds,
  );
  if (!plan.ok) return plan;
  const position = new Map(list.map((e) => [e.id, e.position]));
  const group = new Map(plan.changes.map((c) => [c.id, c.group]));
  const results = await Promise.all(
    plan.order.map((id, k) => {
      const patch = {
        ...(position.get(id) === k + 1 ? {} : { position: k + 1 }),
        ...(group.has(id) ? { superset_group: group.get(id) ?? null } : {}),
      };
      return Object.keys(patch).length ? supabase.from("workout_exercises").update(patch).eq("id", id) : null;
    }),
  );
  const err = results.find((r) => r?.error)?.error;
  return err ? failed("supersetWith", err.code) : { ok: true };
}

/**
 * Pins a note to the exercise (exercise_prefs.note) so it shows in every workout with it; this workout's own note is
 * cleared so the text doesn't show twice. An empty note or null unpins it.
 */
export async function pinExerciseNote(input: unknown): Promise<ActionResult> {
  const parsed = pinNoteSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { supabase, userId } = await requireUser();
  const { data: row } = await supabase.from("workout_exercises").select("id, exercise_slug").eq("id", parsed.data.id).maybeSingle();
  if (!row) return { ok: false, error: "That exercise is no longer in this workout." };
  const note = parsed.data.note || null;
  const pref = await supabase.from("exercise_prefs").upsert({ user_id: userId, exercise_slug: row.exercise_slug, note }, { onConflict: "user_id,exercise_slug" });
  if (pref.error) return failed("pinExerciseNote", pref.error.code);
  if (note) {
    const { error } = await supabase.from("workout_exercises").update({ notes: null }).eq("id", row.id);
    if (error) return failed("pinExerciseNote.clear", error.code);
  }
  return { ok: true };
}

/** Creates a custom exercise (visible only to you) and, if a workout is given, adds it there. */
export async function createCustomExercise(input: unknown): Promise<ActionResult> {
  const parsed = customExerciseSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { supabase, userId } = await requireUser();
  const v = parsed.data;
  const slug = customSlug(() => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32);
  const { error } = await supabase.from("exercises").insert({
    slug,
    name: v.name,
    primary_muscle: v.primaryMuscle,
    secondary_muscles: v.secondaryMuscles,
    equipment: v.equipment,
    mechanic: v.mechanic,
    pattern: patternForMuscle(v.primaryMuscle, v.mechanic),
    level: "beginner",
    tracking_type: v.trackingType,
    instructions: [],
    user_id: userId,
  });
  if (error) return failed("createCustomExercise", error.code);
  if (v.workoutId) {
    const added = await addExercise({ workoutId: v.workoutId, exerciseSlug: slug });
    if (!added.ok) return added;
  }
  return { ok: true, id: slug };
}
