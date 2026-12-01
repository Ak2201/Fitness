"use server";

import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireUser } from "@/lib/auth/session";
import { logFailure } from "@/lib/log";
import { insertWorkout, plannerInputs, saveRows } from "@/lib/workouts/begin.server";
import { getExerciseInfo, getOpenWorkout } from "@/lib/workouts/queries";
import { getPerformed, getRoutine } from "@/lib/workouts/routineQueries";
import {
  applyWorkoutToRoutine,
  cleanRoutineSets,
  diffRoutine,
  planSessionToRoutine,
  routineToWorkout,
  toSaveRoutinePayload,
  workoutToRoutine,
  type RoutineExercise,
} from "@/lib/workouts/routines";
import {
  copySessionSchema,
  deleteFolderSchema,
  folderNameSchema,
  moveItemSchema,
  moveRoutineSchema,
  renameFolderSchema,
  routineIdSchema,
  saveAsRoutineSchema,
  saveRoutineSchema,
  updateRoutineFromWorkoutSchema,
} from "@/lib/validation/routines";
import type { Database } from "@/types/database";

type Client = SupabaseClient<Database>;
export type RoutineActionResult = { ok: true; id?: string } | { ok: false; error: string; fieldErrors?: Record<string, string> };

function invalid(issues: { path: PropertyKey[]; message: string }[]): RoutineActionResult {
  const fieldErrors: Record<string, string> = {};
  for (const i of issues) fieldErrors[i.path.map(String).join(".") || "form"] ??= i.message;
  return { ok: false, error: Object.values(fieldErrors)[0] ?? "Please check your input.", fieldErrors };
}

function failed(step: string, code: string | undefined): RoutineActionResult {
  logFailure("routines", step, { code });
  return { ok: false, error: "Couldn't save that. Please try again." };
}

const notFound: RoutineActionResult = { ok: false, error: "That routine no longer exists." };

/**
 * Saves (creates or replaces) a routine in one transaction. Sets are cleaned on the server so each
 * keeps only the values its exercise's tracking type uses.
 */
async function store(
  supabase: Client,
  r: { id: string | null; name: string; notes: string | null; folderId: string | null; exercises: readonly RoutineExercise[] },
): Promise<RoutineActionResult> {
  const info = await getExerciseInfo(supabase, r.exercises.map((e) => e.exerciseSlug));
  const exercises = r.exercises.map((e) => ({ ...e, sets: cleanRoutineSets(info(e.exerciseSlug)?.trackingType ?? "weight_reps", e.sets) }));
  const { data, error } = await supabase.rpc("save_routine", {
    p_id: r.id as string,
    p_name: r.name,
    p_notes: (r.notes || null) as string,
    p_folder_id: r.folderId as string,
    p_exercises: toSaveRoutinePayload(exercises) as never,
  });
  if (error?.code === "P0002") return notFound;
  if (error || !data) return failed("save", error?.code);
  return { ok: true, id: data };
}

export async function saveRoutine(input: unknown): Promise<RoutineActionResult> {
  const parsed = saveRoutineSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const v = parsed.data;
  const { supabase } = await requireUser();
  return store(supabase, {
    id: v.id,
    name: v.name,
    notes: v.notes,
    folderId: v.folderId,
    exercises: v.exercises.map((e) => ({
      exerciseSlug: e.exerciseSlug,
      supersetGroup: e.supersetGroup,
      restSeconds: e.restSeconds,
      notes: e.notes || null,
      sets: e.sets.map((s) => ({
        type: s.type,
        weightKg: s.weightKg ?? null,
        reps: s.reps ?? null,
        repMin: s.repMin ?? null,
        repMax: s.repMax ?? null,
        durationSeconds: s.durationSeconds ?? null,
        distanceM: s.distanceM ?? null,
      })),
    })),
  });
}

export async function duplicateRoutine(input: unknown): Promise<RoutineActionResult> {
  const parsed = routineIdSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { supabase } = await requireUser();
  const r = await getRoutine(supabase, parsed.data.id);
  if (!r || r.exercises.length === 0) return notFound;
  return store(supabase, { ...r, id: null, name: `${r.name.slice(0, 53)} (copy)` });
}

export async function deleteRoutine(input: unknown): Promise<RoutineActionResult> {
  const parsed = routineIdSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { supabase } = await requireUser();
  const { error } = await supabase.from("routines").delete().eq("id", parsed.data.id);
  return error ? failed("delete", error.code) : { ok: true };
}

/** Moves a routine into a folder (or out of folders with null); it goes to the end of that list. */
export async function moveRoutineToFolder(input: unknown): Promise<RoutineActionResult> {
  const parsed = moveRoutineSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { supabase } = await requireUser();
  let q = supabase.from("routines").select("position").order("position", { ascending: false }).limit(1);
  q = parsed.data.folderId ? q.eq("folder_id", parsed.data.folderId) : q.is("folder_id", null);
  const { data: last } = await q.maybeSingle();
  const { error } = await supabase
    .from("routines")
    .update({ folder_id: parsed.data.folderId, position: Math.min(999, (last?.position ?? -1) + 1) })
    .eq("id", parsed.data.id);
  return error ? failed("moveToFolder", error.code) : { ok: true };
}

/** Swaps neighbours and renumbers 0..n-1 so positions stay tidy. */
async function reorder(supabase: Client, table: "routines" | "routine_folders", list: readonly { id: string; position: number }[], id: string, direction: "up" | "down") {
  const i = list.findIndex((e) => e.id === id);
  const j = direction === "up" ? i - 1 : i + 1;
  if (i === -1 || j < 0 || j >= list.length) return null;
  const order = [...list];
  [order[i], order[j]] = [order[j], order[i]];
  const results = await Promise.all(order.map((e, k) => (e.position === k ? null : supabase.from(table).update({ position: k }).eq("id", e.id))));
  return results.find((r) => r?.error)?.error ?? null;
}

export async function moveRoutine(input: unknown): Promise<RoutineActionResult> {
  const parsed = moveItemSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { supabase } = await requireUser();
  const { data: me } = await supabase.from("routines").select("folder_id").eq("id", parsed.data.id).maybeSingle();
  if (!me) return notFound;
  let q = supabase.from("routines").select("id, position").order("position").order("created_at");
  q = me.folder_id ? q.eq("folder_id", me.folder_id) : q.is("folder_id", null);
  const { data: list } = await q;
  const err = await reorder(supabase, "routines", list ?? [], parsed.data.id, parsed.data.direction);
  return err ? failed("move", err.code) : { ok: true };
}

// ---------------------------------------------------------------------------------------------
// Folders
// ---------------------------------------------------------------------------------------------

export async function createFolder(input: unknown): Promise<RoutineActionResult> {
  const parsed = folderNameSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { supabase } = await requireUser();
  const { data: last } = await supabase.from("routine_folders").select("position").order("position", { ascending: false }).limit(1).maybeSingle();
  const { data, error } = await supabase
    .from("routine_folders")
    .insert({ name: parsed.data.name, position: Math.min(999, (last?.position ?? -1) + 1) })
    .select("id")
    .single();
  if (error || !data) return failed("createFolder", error?.code);
  return { ok: true, id: data.id };
}

export async function renameFolder(input: unknown): Promise<RoutineActionResult> {
  const parsed = renameFolderSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { supabase } = await requireUser();
  const { error } = await supabase.from("routine_folders").update({ name: parsed.data.name }).eq("id", parsed.data.id);
  return error ? failed("renameFolder", error.code) : { ok: true };
}

/** Deletes a folder. Its routines move out of the folder, or are deleted too when asked. */
export async function deleteFolder(input: unknown): Promise<RoutineActionResult> {
  const parsed = deleteFolderSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { supabase } = await requireUser();
  if (parsed.data.deleteRoutines) {
    const r = await supabase.from("routines").delete().eq("folder_id", parsed.data.id);
    if (r.error) return failed("deleteFolder.routines", r.error.code);
  }
  const { error } = await supabase.from("routine_folders").delete().eq("id", parsed.data.id);
  return error ? failed("deleteFolder", error.code) : { ok: true };
}

export async function moveFolder(input: unknown): Promise<RoutineActionResult> {
  const parsed = moveItemSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { supabase } = await requireUser();
  const { data: list } = await supabase.from("routine_folders").select("id, position").order("position").order("created_at");
  const err = await reorder(supabase, "routine_folders", list ?? [], parsed.data.id, parsed.data.direction);
  return err ? failed("moveFolder", err.code) : { ok: true };
}

// ---------------------------------------------------------------------------------------------
// Workouts and routines
// ---------------------------------------------------------------------------------------------

/**
 * Starts a workout from a routine (or reopens the one already in progress). Targets are decided here:
 * the routine's values where it has them, else progressive overload from history.
 */
export async function startRoutine(formData: FormData): Promise<void> {
  const parsed = routineIdSchema.safeParse({ id: formData.get("routineId") });
  if (!parsed.success) redirect("/workout");
  const { supabase, userId } = await requireUser();
  const open = await getOpenWorkout(supabase);
  if (open) redirect(`/workout/log/${open.id}`);

  const routine = await getRoutine(supabase, parsed.data.id);
  if (!routine || routine.exercises.length === 0) redirect("/workout");
  const inputs = await plannerInputs(supabase, userId, routine.exercises.map((e) => e.exerciseSlug), null);
  const rows = routineToWorkout({ exercises: routine.exercises, ...inputs });
  const id = await insertWorkout(supabase, { session_id: null, routine_id: routine.id, name: routine.name.slice(0, 40), is_deload: false });
  await saveRows(supabase, id, rows);
  redirect(`/workout/log/${id}`);
}

/** After a routine-based workout: makes the routine match what was done (only if it changed). */
export async function updateRoutineFromWorkout(input: unknown): Promise<RoutineActionResult> {
  const parsed = updateRoutineFromWorkoutSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { supabase } = await requireUser();
  const done = await getPerformed(supabase, parsed.data.workoutId);
  if (!done?.workout.finished_at || !done.workout.routine_id) return { ok: false, error: "This workout wasn't started from a routine." };
  const routine = await getRoutine(supabase, done.workout.routine_id);
  if (!routine) return notFound;
  if (done.performed.length === 0) return { ok: false, error: "This workout has no logged sets." };
  if (!diffRoutine(routine.exercises, done.performed).changed) return { ok: true, id: routine.id };
  const info = await getExerciseInfo(supabase, done.performed.map((p) => p.exerciseSlug));
  return store(supabase, { ...routine, exercises: applyWorkoutToRoutine(routine.exercises, done.performed, info) });
}

/** "Save as routine" from a finished workout. */
export async function saveWorkoutAsRoutine(input: unknown): Promise<RoutineActionResult> {
  const parsed = saveAsRoutineSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { supabase } = await requireUser();
  const done = await getPerformed(supabase, parsed.data.workoutId);
  if (!done?.workout.finished_at) return { ok: false, error: "Finish the workout first." };
  if (done.performed.length === 0) return { ok: false, error: "This workout has no logged sets." };
  const info = await getExerciseInfo(supabase, done.performed.map((p) => p.exerciseSlug));
  return store(supabase, {
    id: null,
    name: parsed.data.name,
    notes: null,
    folderId: parsed.data.folderId,
    exercises: workoutToRoutine(done.performed.slice(0, 30), info, { keepValues: parsed.data.keepValues }),
  });
}

/** Copies a session of the generated plan into the user's own routines (edit it freely afterwards). */
export async function copyPlanSession(input: unknown): Promise<RoutineActionResult> {
  const parsed = copySessionSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { supabase } = await requireUser();
  const { data: session } = await supabase.from("program_sessions").select("id, name, kind").eq("id", parsed.data.sessionId).maybeSingle();
  if (!session || session.kind !== "lifting") return { ok: false, error: "That plan session no longer exists." };
  const { data: exercises } = await supabase
    .from("program_exercises")
    .select("exercise_slug, position, sets, rep_min, rep_max, rest_seconds")
    .eq("session_id", session.id)
    .order("position");
  if (!exercises?.length) return { ok: false, error: "That plan session has no exercises." };
  return store(supabase, { id: null, name: session.name.slice(0, 60), notes: null, folderId: null, exercises: planSessionToRoutine(exercises) });
}
