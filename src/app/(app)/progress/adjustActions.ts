"use server";

import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { adjustedPlan } from "@/lib/adaptive/apply";
import { checkIsDue, decideAdjustment, type AdjustmentDecision, type AdjustmentReason } from "@/lib/adaptive/decide";
import { explainInCode } from "@/lib/adaptive/explain";
import { getAnthropic } from "@/lib/ai/client";
import { AI_BETAS, AI_MODEL, aiConfigured } from "@/lib/ai/config";
import { EXPLAIN_ADJUSTMENT_SYSTEM } from "@/lib/ai/prompts";
import { recordUsage, takeQuota } from "@/lib/ai/quota";
import { requireUser } from "@/lib/auth/session";
import { addDays, ageFromDob, type Goal, type Sex } from "@/lib/nutrition";
import { programInputFromPlan } from "@/lib/plans/program";
import { getUserToday } from "@/lib/time/server";
import { getTrainingSchedule } from "@/lib/plans/queries";
import { buildProgram } from "@/lib/training";
import { getWorkoutSettings } from "@/lib/workouts/settingsQueries"; // Phase 16: exercises to avoid
import { programPrefs } from "@/lib/workouts/settings";

export interface WeeklyCheck {
  id: string;
  deltaKcal: number;
  reason: AdjustmentReason;
  observedKgPerWeek: number;
  plannedKgPerWeek: number;
  currentTarget: number;
  newTarget: number;
  explanation: string;
  status: string;
}

type Supabase = Awaited<ReturnType<typeof requireUser>>["supabase"];

async function explain(supabase: Supabase, d: AdjustmentDecision, currentTarget: number, goal: Goal): Promise<string> {
  const fallback = explainInCode(d, currentTarget);
  if (!aiConfigured() || d.reason === "not_enough_data") return fallback;
  const usageId = await takeQuota(supabase, "adaptive_explain");
  if (!usageId) return fallback;
  try {
    const res = await getAnthropic().beta.messages.create({
      model: AI_MODEL,
      max_tokens: 2000,
      betas: AI_BETAS,
      fallbacks: "default",
      output_config: { effort: "low" },
      system: EXPLAIN_ADJUSTMENT_SYSTEM,
      // Only the numbers the app already decided on.
      messages: [
        {
          role: "user",
          content: JSON.stringify({
            goal,
            observedKgPerWeek: d.observedKgPerWeek,
            plannedKgPerWeek: d.plannedKgPerWeek,
            reason: d.reason,
            currentTargetKcal: currentTarget,
            suggestedChangeKcal: d.deltaKcal,
            newTargetKcal: d.newTarget,
          }),
        },
      ],
    });
    await recordUsage(supabase, usageId, res.usage);
    if (res.stop_reason === "refusal") return fallback;
    const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("").trim();
    return text ? text.slice(0, 1200) : fallback;
  } catch (e) {
    console.error("[adaptive] explain failed", e instanceof Anthropic.APIError ? e.status : "unknown");
    return fallback;
  }
}

/**
 * This week's calorie check for the current plan: reuses a recent one, otherwise decides in code,
 * stores the result (so it runs at most weekly) and adds an explanation. Null when there's no plan.
 */
export async function getWeeklyCheck(): Promise<WeeklyCheck | null> {
  const { supabase, userId } = await requireUser();
  const today = await getUserToday();
  const { data: plan } = await supabase.from("plans").select("*").order("version", { ascending: false }).limit(1).maybeSingle();
  if (!plan) return null;

  const toView = (row: { id: string; suggested_delta: number; reason: string; observed_kg_per_week: number; planned_kg_per_week: number; explanation: string | null; status: string }): WeeklyCheck => ({
    id: row.id,
    deltaKcal: row.suggested_delta,
    reason: row.reason as AdjustmentReason,
    observedKgPerWeek: Number(row.observed_kg_per_week),
    plannedKgPerWeek: Number(row.planned_kg_per_week),
    currentTarget: plan.calorie_target,
    newTarget: plan.calorie_target + row.suggested_delta,
    explanation: row.explanation ?? "",
    status: row.status,
  });

  const { data: last } = await supabase
    .from("plan_adjustments")
    .select("*")
    .eq("plan_id", plan.id)
    .order("created_on", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (last && !checkIsDue(last.created_on, today)) return toView(last);

  const planStart = plan.created_at.slice(0, 10);
  const [{ data: profile }, { data: weights }, { data: food }] = await Promise.all([
    supabase.from("profiles").select("sex").eq("id", userId).maybeSingle(),
    supabase.from("body_metrics").select("measured_on, weight_kg").gte("measured_on", planStart).order("measured_on"),
    supabase.from("food_logs").select("logged_on, calories").gte("logged_on", addDays(today, -13)).lte("logged_on", today),
  ]);
  if (profile?.sex !== "male" && profile?.sex !== "female") return null;

  const byDay = new Map<string, number>();
  for (const f of food ?? []) byDay.set(f.logged_on, (byDay.get(f.logged_on) ?? 0) + Number(f.calories));
  const avgIntake = byDay.size >= 7 ? [...byDay.values()].reduce((t, v) => t + v, 0) / byDay.size : null;

  const decision = decideAdjustment({
    goal: plan.goal as Goal,
    weeklyRateKg: Number(plan.weekly_rate_kg),
    calorieTarget: plan.calorie_target,
    sex: profile.sex as Sex,
    planStart,
    today,
    weighIns: (weights ?? []).map((w) => ({ date: w.measured_on, weightKg: Number(w.weight_kg) })),
    avgIntakeKcal: avgIntake,
  });

  // Not enough data: say so, but don't store a check (try again tomorrow).
  if (decision.reason === "not_enough_data") {
    return { id: "", deltaKcal: 0, reason: decision.reason, observedKgPerWeek: 0, plannedKgPerWeek: decision.plannedKgPerWeek, currentTarget: plan.calorie_target, newTarget: plan.calorie_target, explanation: explainInCode(decision, plan.calorie_target), status: "info" };
  }

  const explanation = await explain(supabase, decision, plan.calorie_target, plan.goal as Goal);
  const { data: row, error } = await supabase
    .from("plan_adjustments")
    .upsert(
      {
        user_id: userId,
        plan_id: plan.id,
        created_on: today,
        observed_kg_per_week: decision.observedKgPerWeek!,
        planned_kg_per_week: decision.plannedKgPerWeek,
        suggested_delta: decision.deltaKcal,
        reason: decision.reason,
        explanation,
        status: decision.deltaKcal === 0 ? "dismissed" : "suggested",
      },
      { onConflict: "plan_id,created_on" },
    )
    .select("*")
    .single();
  if (error || !row) {
    console.error("[adaptive] save failed", error?.code ?? "unknown");
    return null;
  }
  return toView(row);
}

const idSchema = z.object({ id: z.uuid() });

/** Applies a suggestion: a new plan version with the changed target (old version kept) and its program. */
export async function applyAdjustment(input: unknown): Promise<{ ok: true; planId: string } | { ok: false; error: string }> {
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Unknown suggestion." };
  const { supabase, userId } = await requireUser();

  const { data: adj } = await supabase.from("plan_adjustments").select("*").eq("id", parsed.data.id).maybeSingle();
  if (!adj || adj.status !== "suggested" || adj.suggested_delta === 0) return { ok: false, error: "That suggestion is no longer available." };

  const [{ data: plan }, { data: profile }, { data: weight }] = await Promise.all([
    supabase.from("plans").select("*").order("version", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("profiles").select("sex, date_of_birth, experience_level").eq("id", userId).maybeSingle(),
    supabase.from("body_metrics").select("weight_kg").order("measured_on", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (!plan || plan.id !== adj.plan_id) return { ok: false, error: "Your plan has changed since this suggestion." };
  if ((profile?.sex !== "male" && profile?.sex !== "female") || !profile.date_of_birth) return { ok: false, error: "Your profile is incomplete." };

  const next = adjustedPlan(plan, adj.suggested_delta, profile.sex, ageFromDob(profile.date_of_birth, await getUserToday()), weight ? Number(weight.weight_kg) : Number(plan.start_weight_kg));
  const { data: created, error } = await supabase.from("plans").insert({ ...next, user_id: userId }).select("*").single();
  if (error || !created) {
    console.error("[adaptive] apply failed", error?.code ?? "unknown");
    return { ok: false, error: "Couldn't apply that. Please try again." };
  }

  const program = buildProgram({ ...programInputFromPlan(created, profile.experience_level, await getTrainingSchedule(supabase)), ...programPrefs(await getWorkoutSettings(supabase, userId)) });
  const rpc = await supabase.rpc("create_program", { p_plan_id: created.id, p_program: program as never });
  if (rpc.error) console.error("[adaptive] program failed", rpc.error.code ?? "unknown"); // plan page offers "Generate my schedule"

  await supabase.from("plan_adjustments").update({ status: "applied", applied_plan_id: created.id }).eq("id", adj.id);
  return { ok: true, planId: created.id };
}

export async function dismissAdjustment(input: unknown): Promise<{ ok: boolean }> {
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return { ok: false };
  const { supabase } = await requireUser();
  const { error } = await supabase.from("plan_adjustments").update({ status: "dismissed" }).eq("id", parsed.data.id).eq("status", "suggested");
  return { ok: !error };
}
