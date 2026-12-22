"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { logFailure } from "@/lib/log";
import { applyAvoidChange, avoidChangeSchema } from "@/lib/training/avoid";
import { EXERCISES_BY_SLUG } from "@/lib/training/library";
import { getWorkoutSettings } from "@/lib/workouts/settingsQueries";

export type AvoidResult = { ok: true; avoid: string[] } | { ok: false; error: string };

/**
 * Adds or removes one exercise on the signed-in user's avoid list (profiles.workout_settings.avoidExercises, own row).
 * Only exercises from the library or the user's own custom exercises can be added; removing always works, so a
 * deleted custom exercise can still be taken off the list. Other settings are kept as stored.
 */
export async function setAvoidExercise(input: unknown): Promise<AvoidResult> {
  const parsed = avoidChangeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Pick an exercise from the list." };
  const { slug, avoid } = parsed.data;
  const { supabase, userId } = await requireUser();

  if (avoid && !EXERCISES_BY_SLUG.has(slug)) {
    // RLS: only the user's own custom exercises (and the shared library) are visible.
    const { data, error } = await supabase.from("exercises").select("slug").eq("slug", slug).eq("user_id", userId).maybeSingle();
    if (error) {
      logFailure("avoid-exercises", "lookup", error);
      return { ok: false, error: "Couldn't save that. Please try again." };
    }
    if (!data) return { ok: false, error: "Pick an exercise from the list." };
  }

  const settings = await getWorkoutSettings(supabase, userId);
  const next = applyAvoidChange(settings.avoidExercises, { slug, avoid });
  if (!next.ok) return next;
  const { error } = await supabase
    .from("profiles")
    .update({ workout_settings: { ...settings, avoidExercises: next.list } })
    .eq("id", userId);
  if (error) {
    logFailure("avoid-exercises", "save", error);
    return { ok: false, error: "Couldn't save that. Please try again." };
  }
  revalidatePath("/workout", "layout");
  revalidatePath("/more/workout-settings", "layout");
  return { ok: true, avoid: next.list };
}
