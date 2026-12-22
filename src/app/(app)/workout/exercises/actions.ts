"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { logFailure } from "@/lib/log";
import { archiveExerciseSchema, customExerciseEditSchema } from "@/lib/validation/exercises";
import { planCustomExerciseUpdate } from "@/lib/workouts/custom";
import { asTrackingType } from "@/lib/workouts/tracking";

export type ExerciseActionResult = { ok: true } | { ok: false; error: string; fieldErrors?: Record<string, string> };

function invalid(issues: { path: PropertyKey[]; message: string }[]): ExerciseActionResult {
  const fieldErrors: Record<string, string> = {};
  for (const i of issues) fieldErrors[String(i.path[0] ?? "form")] ??= i.message;
  return { ok: false, error: Object.values(fieldErrors)[0] ?? "Please check your input.", fieldErrors };
}

function failed(step: string, code: string | undefined): ExerciseActionResult {
  logFailure("exercises", step, { code });
  return { ok: false, error: "Couldn't save that. Please try again." };
}

const NOT_FOUND: ExerciseActionResult = { ok: false, error: "That exercise wasn't found." };

function refresh(slug: string) {
  // Names and muscles show on workouts, routines, stats and the exercise pages.
  revalidatePath("/workout", "layout");
  revalidatePath(`/workout/exercises/${slug}`);
}

/**
 * Edits one of your custom exercises: name, muscles, equipment, type and how it's measured. The pattern is recomputed
 * on the server; the tracking type only changes while nothing uses the exercise (planCustomExerciseUpdate).
 */
export async function updateCustomExercise(input: unknown): Promise<ExerciseActionResult> {
  const parsed = customExerciseEditSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const v = parsed.data;
  const { supabase } = await requireUser();

  // RLS shows only library rows and your own; user_id not null leaves just yours.
  const { data: current, error: readError } = await supabase
    .from("exercises")
    .select("slug, tracking_type")
    .eq("slug", v.slug)
    .not("user_id", "is", null)
    .maybeSingle();
  if (readError) return failed("updateCustomExercise.read", readError.code);
  if (!current) return NOT_FOUND;

  const currentType = asTrackingType(current.tracking_type);
  let usage = { loggedSets: 0, routineUses: 0 };
  if (v.trackingType !== currentType) {
    const [sets, routines] = await Promise.all([
      supabase.from("workout_sets").select("id", { count: "exact", head: true }).eq("exercise_slug", v.slug),
      supabase.from("routine_exercises").select("id", { count: "exact", head: true }).eq("exercise_slug", v.slug),
    ]);
    if (sets.error || routines.error) return failed("updateCustomExercise.usage", (sets.error ?? routines.error)?.code);
    usage = { loggedSets: sets.count ?? 0, routineUses: routines.count ?? 0 };
  }

  const plan = planCustomExerciseUpdate(v, { trackingType: currentType }, usage);
  if (!plan.ok) return { ok: false, error: plan.error, fieldErrors: { [plan.field]: plan.error } };

  const { data: updated, error } = await supabase
    .from("exercises")
    .update({ ...plan.row, updated_at: new Date().toISOString() })
    .eq("slug", v.slug)
    .not("user_id", "is", null)
    .select("slug");
  if (error) return failed("updateCustomExercise", error.code);
  // An update RLS filters out matches no rows without an error.
  if (!updated?.length) return NOT_FOUND;
  refresh(v.slug);
  return { ok: true };
}

/** Archives (hides from pickers and the library list, keeping its history) or restores one of your custom exercises. */
export async function setExerciseArchived(input: unknown): Promise<ExerciseActionResult> {
  const parsed = archiveExerciseSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { slug, archived } = parsed.data;
  const { supabase } = await requireUser();
  const { data: updated, error } = await supabase
    .from("exercises")
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq("slug", slug)
    .not("user_id", "is", null)
    .select("slug");
  if (error) return failed(archived ? "archiveExercise" : "restoreExercise", error.code);
  if (!updated?.length) return NOT_FOUND;
  refresh(slug);
  return { ok: true };
}
