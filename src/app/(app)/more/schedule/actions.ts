"use server";

import { requireUser } from "@/lib/auth/session";
import { programInputFromPlan } from "@/lib/plans/program";
import { getTrainingSchedule } from "@/lib/plans/queries";
import { planWithSchedule } from "@/lib/plans/schedule";
import { buildProgram, type CardioType } from "@/lib/training";
import { getWorkoutSettings } from "@/lib/workouts/settingsQueries"; // Phase 16: exercises to avoid
import { programPrefs } from "@/lib/workouts/settings";
import { normalizeDays, scheduleSchema } from "@/lib/validation/schedule";

export type SaveScheduleResult = { ok: true; planId: string | null; changed: boolean } | { ok: false; error: string };

const sameSet = (a: readonly unknown[], b: readonly unknown[]) => a.length === b.length && a.every((x) => b.includes(x));

/**
 * Saves when the user can train and do cardio. If that changes the weekly program, a new plan
 * version is created (calories carry over; training vs rest-day split recalculated) with a program
 * built on the chosen days. The old version is kept for history.
 */
export async function saveSchedule(input: unknown): Promise<SaveScheduleResult> {
  const parsed = scheduleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check your days." };
  const { supabase, userId } = await requireUser();

  const gymDays = normalizeDays(parsed.data.gymDays);
  const cardioTypes = parsed.data.cardioTypes as CardioType[];
  const cardioDays: Partial<Record<CardioType, number[]>> = {};
  for (const t of cardioTypes) {
    const d = parsed.data.cardioDays[t];
    if (d?.length) cardioDays[t] = normalizeDays(d);
  }

  const [previous, { data: plan }, { data: profile }] = await Promise.all([
    getTrainingSchedule(supabase),
    supabase.from("plans").select("*").order("version", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("profiles").select("sex, experience_level").eq("id", userId).maybeSingle(),
  ]);

  const saved = await supabase
    .from("training_schedule")
    .upsert({ user_id: userId, gym_days: gymDays, cardio_days: cardioDays }, { onConflict: "user_id" });
  if (saved.error) {
    console.error("[schedule] save failed", saved.error.code ?? "unknown");
    return { ok: false, error: "Couldn't save your days. Please try again." };
  }
  if (!plan) return { ok: true, planId: null, changed: true };

  const unchanged =
    previous !== null &&
    sameSet(previous.gymDays, gymDays) &&
    JSON.stringify(previous.cardioDays) === JSON.stringify(cardioDays) &&
    sameSet(plan.cardio_types, cardioTypes) &&
    plan.training_days === gymDays.length;
  if (unchanged) return { ok: true, planId: plan.id, changed: false };

  if (profile?.sex !== "male" && profile?.sex !== "female") return { ok: false, error: "Your profile is incomplete." };
  const next = planWithSchedule(plan, { trainingDays: gymDays.length, cardioTypes }, profile.sex);
  const { data: created, error } = await supabase.from("plans").insert({ ...next, user_id: userId }).select("*").single();
  if (error || !created) {
    console.error("[schedule] plan insert failed", error?.code ?? "unknown");
    return { ok: false, error: "Couldn't update your plan. Please try again." };
  }
  const program = buildProgram({ ...programInputFromPlan(created, profile.experience_level, { gymDays, cardioDays }), ...programPrefs(await getWorkoutSettings(supabase, userId)) });
  const rpc = await supabase.rpc("create_program", { p_plan_id: created.id, p_program: program as never });
  if (rpc.error) console.error("[schedule] program failed", rpc.error.code ?? "unknown"); // plan page offers a retry
  return { ok: true, planId: created.id, changed: true };
}
