"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { logFailure } from "@/lib/log";
import { workoutSettingsInputSchema } from "@/lib/workouts/settings";
import { normaliseWorkoutSettings } from "@/lib/workouts/settingsEdit";

export type ActionResult = { ok: true } | { ok: false; error: string };

/** Saves More → Workout settings to the signed-in user's own profile (strict check; plates/bars tidied on the server). */
export async function saveWorkoutSettings(input: unknown): Promise<ActionResult> {
  const parsed = workoutSettingsInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check your settings." };
  const settings = normaliseWorkoutSettings(parsed.data);
  const { supabase, userId } = await requireUser();
  const { error } = await supabase.from("profiles").update({ workout_settings: settings }).eq("id", userId);
  if (error) {
    logFailure("workout-settings", "save", error);
    return { ok: false, error: "Couldn't save that. Please try again." };
  }
  revalidatePath("/workout", "layout");
  revalidatePath("/more/workout-settings");
  return { ok: true };
}
