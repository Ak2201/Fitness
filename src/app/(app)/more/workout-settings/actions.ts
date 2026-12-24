"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { logFailure } from "@/lib/log";
import { programInputFromPlan, sameProgramExercises } from "@/lib/plans/program";
import { getTrainingSchedule } from "@/lib/plans/queries";
import { planWithSchedule } from "@/lib/plans/schedule";
import { buildProgram } from "@/lib/training";
import { sameItems } from "@/lib/training/equipment";
import { getProgramForPlan } from "@/lib/training/queries";
import { programPrefs, workoutSettingsInputSchema } from "@/lib/workouts/settings";
import { normaliseWorkoutSettings } from "@/lib/workouts/settingsEdit";
import { getWorkoutSettings } from "@/lib/workouts/settingsQueries";

/** offerRebuild (Phase 19): your equipment changed and you have a plan, so the screen asks "Rebuild my plan?". */
export type ActionResult = { ok: true; offerRebuild?: true } | { ok: false; error: string };

/** Saves More → Workout settings to the signed-in user's own profile (strict check; plates/bars tidied on the server). */
export async function saveWorkoutSettings(input: unknown): Promise<ActionResult> {
  const parsed = workoutSettingsInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check your settings." };
  const { supabase, userId } = await requireUser();
  // Phase 16: the avoid list has its own screen (More → Workout settings → Exercises to avoid) and is saved there;
  // keep the stored list so a form opened before a change there can't put the old list back.
  const stored = await getWorkoutSettings(supabase, userId);
  const settings = normaliseWorkoutSettings({ ...parsed.data, avoidExercises: stored.avoidExercises });
  const { error } = await supabase.from("profiles").update({ workout_settings: settings }).eq("id", userId);
  if (error) {
    logFailure("workout-settings", "save", error);
    return { ok: false, error: "Couldn't save that. Please try again." };
  }
  revalidatePath("/workout", "layout");
  revalidatePath("/more/workout-settings");
  // Phase 19: changed equipment doesn't rewrite your plan by itself; offer a rebuild when there is one.
  if (!sameItems(stored.equipment.items, settings.equipment.items)) {
    const { data: plan } = await supabase.from("plans").select("id").order("version", { ascending: false }).limit(1).maybeSingle();
    if (plan) return { ok: true, offerRebuild: true };
  }
  return { ok: true };
}

/** unchanged: the rebuilt program would use exactly the same exercises, so no new version was saved. */
export type RebuildResult = { ok: true; planId: string; unchanged?: true } | { ok: false; error: string };

/**
 * "Rebuild my plan" after changing equipment (Phase 19): like a schedule change, a new plan version with the same
 * numbers, days and cardio (the old one is kept), and its program built with the saved equipment and avoid list.
 * Takes no input: everything is read from the user's own rows. Routines are never changed.
 */
export async function rebuildPlanForEquipment(): Promise<RebuildResult> {
  const { supabase, userId } = await requireUser();
  const [{ data: plan }, { data: profile }, schedule, settings] = await Promise.all([
    supabase.from("plans").select("*").order("version", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("profiles").select("sex, experience_level").eq("id", userId).maybeSingle(),
    getTrainingSchedule(supabase),
    getWorkoutSettings(supabase, userId),
  ]);
  if (!plan) return { ok: false, error: "There's no plan to rebuild yet." };
  if (profile?.sex !== "male" && profile?.sex !== "female") return { ok: false, error: "Your profile is incomplete." };

  let program;
  try {
    program = buildProgram({ ...programInputFromPlan(plan, profile.experience_level, schedule), ...programPrefs(settings) });
  } catch (e) {
    logFailure("workout-settings", "rebuild-input", e);
    return { ok: false, error: "Couldn't rebuild your plan. Please try again." };
  }
  // Same exercises as now (e.g. no other option for a slot, or the change didn't matter): don't add an identical version.
  const current = await getProgramForPlan(supabase, plan.id).catch(() => null);
  if (current && sameProgramExercises(program, current.sessions)) return { ok: true, planId: plan.id, unchanged: true };

  const next = planWithSchedule(plan, { trainingDays: plan.training_days, cardioTypes: programInputFromPlan(plan, profile.experience_level).cardioTypes }, profile.sex);
  const { data: created, error } = await supabase.from("plans").insert({ ...next, user_id: userId }).select("*").single();
  if (error || !created) {
    logFailure("workout-settings", "rebuild-plan", error);
    return { ok: false, error: "Couldn't rebuild your plan. Please try again." };
  }
  // The new version has the same days, length, goal and cardio, so the program built above is its program.
  const rpc = await supabase.rpc("create_program", { p_plan_id: created.id, p_program: program as never });
  if (rpc.error) logFailure("workout-settings", "rebuild-program", rpc.error); // the plan page offers "Generate my schedule"

  revalidatePath("/workout", "layout");
  revalidatePath("/dashboard");
  revalidatePath("/plan", "layout");
  return { ok: true, planId: created.id };
}
