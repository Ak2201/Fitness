"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { logFailure } from "@/lib/log";
import { getUserTimeZone, getUserToday } from "@/lib/time/server";
import { MAX_DURATION_SECONDS, planEditedTimes } from "@/lib/workouts/editTimes";
import { WORKOUT_PHOTO_BUCKET } from "@/lib/workouts/photos";
import { editWorkoutSchema, idSchema } from "@/lib/validation/workout";
import type { ActionResult } from "../actions";

function invalid(issues: { path: PropertyKey[]; message: string }[]): ActionResult {
  const fieldErrors: Record<string, string> = {};
  for (const i of issues) fieldErrors[String(i.path[0] ?? "form")] ??= i.message;
  return { ok: false, error: Object.values(fieldErrors)[0] ?? "Please check your input.", fieldErrors };
}

function failed(step: string, code: string | undefined): ActionResult {
  logFailure("workout", step, { code });
  return { ok: false, error: "Couldn't save that. Please try again." };
}

const GONE: ActionResult = { ok: false, error: "That workout no longer exists." };

/**
 * Records, exercise history, stats, the training queue and the goal date are all worked out from the
 * workout rows when a page renders, so after an edit it's enough to drop any rendered copies.
 */
function refreshDerivedPages() {
  revalidatePath("/workout", "layout");
  revalidatePath("/dashboard");
  revalidatePath("/progress");
  revalidatePath("/activity");
}

/**
 * Saves the title, place, notes, date, start time and duration of a finished workout. Times are worked out
 * here from the user's time zone and today (never trusted from the client). The workout stays finished:
 * finished_at is only ever moved to start + duration, and only rows that are already finished match.
 */
export async function updateWorkoutDetails(input: unknown): Promise<ActionResult> {
  const parsed = editWorkoutSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const v = parsed.data;
  const { supabase } = await requireUser();

  const { data: workout } = await supabase
    .from("workout_logs")
    .select("id, performed_on, started_at, finished_at, duration_seconds")
    .eq("id", v.workoutId)
    .maybeSingle();
  if (!workout) return GONE;
  if (!workout.finished_at) return { ok: false, error: "Finish this workout before editing it." };

  const elapsed = Math.round((Date.parse(workout.finished_at) - Date.parse(workout.started_at)) / 1000);
  const storedDuration = workout.duration_seconds ?? (elapsed >= 0 && elapsed <= MAX_DURATION_SECONDS ? elapsed : null);
  const [today, timeZone] = await Promise.all([getUserToday(), getUserTimeZone()]);
  const times = planEditedTimes({
    date: v.date,
    startTime: v.startTime,
    durationMinutes: v.durationMinutes,
    timeZone,
    today,
    now: new Date(),
    current: { startedAt: workout.started_at, durationSeconds: storedDuration, performedOn: workout.performed_on },
  });
  if (!times.ok) return { ok: false, error: Object.values(times.fieldErrors)[0], fieldErrors: times.fieldErrors };

  const { data, error } = await supabase
    .from("workout_logs")
    .update({ name: v.name, notes: v.notes || null, ...(v.place !== undefined ? { place: v.place } : {}), ...(times.unchanged ? {} : times.values) })
    .eq("id", v.workoutId)
    .not("finished_at", "is", null)
    .select("id")
    .maybeSingle();
  if (error) return failed("updateWorkoutDetails", error.code);
  if (!data) return GONE;
  refreshDerivedPages();
  return { ok: true, id: data.id };
}

/** Deletes a finished workout with its exercises and sets (the database cascades), then goes back to Workout. */
export async function deleteWorkout(input: unknown): Promise<ActionResult> {
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { supabase } = await requireUser();

  // Photo files don't cascade with their rows: note them now, remove them once the workout is deleted.
  const { data: photos } = await supabase.from("workout_photos").select("storage_path").eq("workout_log_id", parsed.data.id);
  const photoPaths = (photos ?? []).map((p) => p.storage_path);

  const { data, error } = await supabase
    .from("workout_logs")
    .delete()
    .eq("id", parsed.data.id)
    .not("finished_at", "is", null)
    .select("id");
  if (error) return failed("deleteWorkout", error.code);
  if (!data || data.length === 0) return GONE;
  if (photoPaths.length > 0) {
    const { error: fileError } = await supabase.storage.from(WORKOUT_PHOTO_BUCKET).remove(photoPaths);
    if (fileError) logFailure("workout", "deleteWorkout.photos", fileError); // files stay in the user's folder; account deletion still removes them
  }
  refreshDerivedPages();
  redirect("/workout");
}
