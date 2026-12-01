"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { buildPlan } from "@/lib/nutrition";
import { resolveToday, toBodyMetricUpsert, toPlanInput, toPlanInsert, toProfileUpdate } from "@/lib/plans/mapping";
import { dayTypeColumns, dayTypesFor } from "@/lib/plans/program";
import { buildProgram } from "@/lib/training";
import { makeOnboardingSchema } from "@/lib/validation/onboarding";

export interface CreatePlanResult {
  error: string;
  fieldErrors?: Record<string, string>;
}

/**
 * Validates onboarding answers, recomputes the plan on the server (client numbers are never trusted),
 * saves profile + today's weigh-in + a new plan version (with training/rest-day targets) and its
 * weekly program, then redirects to the review page.
 * Errors never include the user's health values.
 */
export async function createPlan(values: unknown, clientToday?: string): Promise<CreatePlanResult> {
  const { supabase, userId } = await requireUser();
  const today = resolveToday(typeof clientToday === "string" ? clientToday : undefined);

  // The number of training days always follows the chosen gym days.
  const input =
    values && typeof values === "object" && Array.isArray((values as { gymDays?: unknown }).gymDays)
      ? { ...values, trainingDays: (values as { gymDays: unknown[] }).gymDays.length }
      : values;
  const parsed = makeOnboardingSchema(today).safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      fieldErrors[key] ??= issue.message;
    }
    return { error: "Some answers need another look.", fieldErrors };
  }
  const v = parsed.data;
  const numbers = buildPlan(toPlanInput(v), today);
  const dayTypes = dayTypesFor({
    calorieTarget: numbers.calorieTarget,
    carbG: numbers.carbG,
    trainingDays: v.trainingDays,
    sex: v.sex,
  });
  const program = buildProgram({
    trainingDays: v.trainingDays,
    minutesPerSession: v.minutesPerSession,
    experience: v.experienceLevel,
    goal: v.goal,
    cardioTypes: v.cardioTypes,
    gymDays: v.gymDays,
    cardioDays: v.cardioDays,
  });

  const profile = await supabase.from("profiles").update(toProfileUpdate(v)).eq("id", userId);
  if (profile.error) return failure("profile", profile.error.code);

  const metric = await supabase
    .from("body_metrics")
    .upsert(toBodyMetricUpsert(v, userId, today), { onConflict: "user_id,measured_on" });
  if (metric.error) return failure("body_metrics", metric.error.code);

  const latest = await supabase
    .from("plans")
    .select("version")
    .eq("user_id", userId)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (latest.error) return failure("plans.select", latest.error.code);

  const inserted = await supabase
    .from("plans")
    .insert({ ...toPlanInsert(v, numbers, userId, (latest.data?.version ?? 0) + 1), ...dayTypeColumns(dayTypes) })
    .select("id")
    .single();
  if (inserted.error) return failure("plans.insert", inserted.error.code);

  const created = await supabase.rpc("create_program", { p_plan_id: inserted.data.id, p_program: program as never });
  if (created.error) {
    // The plan is saved; the review page offers "Generate my schedule" to retry.
    console.error("[createPlan] create_program failed", created.error.code ?? "unknown");
  }

  redirect(`/plan/${inserted.data.id}`);
}

function failure(step: string, code: string | undefined): CreatePlanResult {
  // Log only the step and DB error code — never user values.
  console.error(`[createPlan] ${step} failed`, code ?? "unknown");
  return { error: "We couldn't save your plan. Please try again." };
}
