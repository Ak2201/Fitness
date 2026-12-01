"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { getUserToday } from "@/lib/time/server";
import { isDeloadWeek } from "@/lib/training/progression";
import { getOpenWorkout } from "@/lib/workouts/queries";
import { programWeekNumber } from "@/lib/workouts/week";
import { finishWorkoutSchema, idSchema, saveSetSchema, startWorkoutSchema } from "@/lib/validation/workout";

export type ActionResult = { ok: true; id?: string } | { ok: false; error: string; fieldErrors?: Record<string, string> };

function invalid(issues: { path: PropertyKey[]; message: string }[]): ActionResult {
  const fieldErrors: Record<string, string> = {};
  for (const i of issues) fieldErrors[String(i.path[0] ?? "form")] ??= i.message;
  return { ok: false, error: Object.values(fieldErrors)[0] ?? "Please check your input.", fieldErrors };
}

function failed(step: string, code: string | undefined): ActionResult {
  console.error(`[workout] ${step} failed`, code ?? "unknown");
  return { ok: false, error: "Couldn't save that. Please try again." };
}

/**
 * Starts a workout from a program session (or reopens the one already in progress).
 * Deload weeks are worked out from the program's start date.
 */
export async function startWorkout(formData: FormData): Promise<void> {
  const parsed = startWorkoutSchema.safeParse({ sessionId: formData.get("sessionId") });
  if (!parsed.success) redirect("/workout");
  const { supabase } = await requireUser();

  const open = await getOpenWorkout(supabase);
  if (open) redirect(`/workout/log/${open.id}`);

  const { data: session } = await supabase.from("program_sessions").select("*").eq("id", parsed.data.sessionId).maybeSingle();
  if (!session || session.kind !== "lifting") redirect("/workout");
  const { data: program } = await supabase
    .from("workout_programs")
    .select("created_at, deload_every_weeks")
    .eq("id", session.program_id)
    .maybeSingle();

  const today = await getUserToday();
  const week = program ? programWeekNumber(program.created_at.slice(0, 10), today) : 1;
  const isDeload = program ? isDeloadWeek(week, program.deload_every_weeks) : false;

  const { data: created, error } = await supabase
    .from("workout_logs")
    .insert({ session_id: session.id, name: session.name, performed_on: today, is_deload: isDeload })
    .select("id")
    .single();

  if (error?.code === "23505") {
    // Started in another tab a moment ago.
    const again = await getOpenWorkout(supabase);
    if (again) redirect(`/workout/log/${again.id}`);
  }
  if (error || !created) {
    console.error("[workout] start failed", error?.code ?? "unknown");
    redirect("/workout");
  }
  redirect(`/workout/log/${created.id}`);
}

/** Saves one set immediately (insert, or update if that set number was already saved). */
export async function saveSet(input: unknown): Promise<ActionResult> {
  const { supabase, userId } = await requireUser();
  const parsed = saveSetSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const v = parsed.data;

  const { data, error } = await supabase
    .from("workout_sets")
    .upsert(
      {
        user_id: userId,
        workout_log_id: v.workoutId,
        exercise_slug: v.exerciseSlug,
        position: v.position,
        set_number: v.setNumber,
        weight_kg: v.weightKg,
        reps: v.reps,
        rpe: v.rpe,
        set_type: v.isWarmup ? "warmup" : "normal",
        target_rep_min: v.targetRepMin,
        target_rep_max: v.targetRepMax,
      },
      { onConflict: "workout_log_id,exercise_slug,set_number" },
    )
    .select("id")
    .single();
  if (error || !data) return failed("saveSet", error?.code);
  return { ok: true, id: data.id };
}

export async function deleteSet(input: unknown): Promise<ActionResult> {
  const { supabase } = await requireUser();
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { error } = await supabase.from("workout_sets").delete().eq("id", parsed.data.id);
  return error ? failed("deleteSet", error.code) : { ok: true };
}

export async function finishWorkout(input: unknown): Promise<ActionResult> {
  const { supabase } = await requireUser();
  const parsed = finishWorkoutSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);

  const { count } = await supabase
    .from("workout_sets")
    .select("id", { count: "exact", head: true })
    .eq("workout_log_id", parsed.data.workoutId);
  if (!count) return { ok: false, error: "Log at least one set, or discard this workout." };

  const { error } = await supabase
    .from("workout_logs")
    .update({ finished_at: new Date().toISOString(), notes: parsed.data.notes || null })
    .eq("id", parsed.data.workoutId)
    .is("finished_at", null);
  if (error) return failed("finishWorkout", error.code);
  redirect(`/workout/history/${parsed.data.workoutId}`);
}

export async function discardWorkout(input: unknown): Promise<ActionResult> {
  const { supabase } = await requireUser();
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { error } = await supabase.from("workout_logs").delete().eq("id", parsed.data.id);
  if (error) return failed("discardWorkout", error.code);
  redirect("/workout");
}
