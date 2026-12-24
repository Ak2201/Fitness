"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { dayTypeColumns, dayTypesFor, programInputFromPlan } from "@/lib/plans/program";
import { getTrainingSchedule } from "@/lib/plans/queries";
import { buildProgram } from "@/lib/training";
import { getWorkoutSettings } from "@/lib/workouts/settingsQueries"; // Phase 16: exercises to avoid
import { programPrefs } from "@/lib/workouts/settings";

const planIdSchema = z.uuid();

/**
 * Generates the weekly program for a plan that doesn't have one yet (plans created before
 * Phase 2, or if program creation failed). Also fills in missing training/rest-day targets.
 */
export async function generateProgram(formData: FormData): Promise<void> {
  const parsed = planIdSchema.safeParse(formData.get("planId"));
  if (!parsed.success) redirect("/dashboard");
  const planId = parsed.data;

  const { supabase, userId } = await requireUser();
  const [{ data: plan }, { data: profile }, { data: existing }] = await Promise.all([
    supabase.from("plans").select("*").eq("id", planId).maybeSingle(),
    supabase.from("profiles").select("experience_level, sex").eq("id", userId).maybeSingle(),
    supabase.from("workout_programs").select("id").eq("plan_id", planId).maybeSingle(),
  ]);
  if (!plan) redirect("/dashboard"); // RLS: not this user's plan, or gone
  if (existing) redirect(`/plan/${planId}`);

  if (plan.training_day_calories === null && (profile?.sex === "male" || profile?.sex === "female")) {
    const split = dayTypesFor({
      calorieTarget: plan.calorie_target,
      carbG: plan.carb_g,
      trainingDays: plan.training_days,
      sex: profile.sex,
    });
    const { error } = await supabase.from("plans").update(dayTypeColumns(split)).eq("id", planId);
    if (error) console.error("[generateProgram] plans.update failed", error.code ?? "unknown");
  }

  const program = buildProgram({ ...programInputFromPlan(plan, profile?.experience_level, await getTrainingSchedule(supabase)), ...programPrefs(await getWorkoutSettings(supabase, userId)) });
  const { error } = await supabase.rpc("create_program", { p_plan_id: planId, p_program: program as never });
  if (error) console.error("[generateProgram] create_program failed", error.code ?? "unknown");

  redirect(`/plan/${planId}`);
}
