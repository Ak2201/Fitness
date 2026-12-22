"use server";

import { estimateActivityKcal, metFor } from "@/lib/activity/met";
import { requireUser } from "@/lib/auth/session";
import { dropGymOverlaps, gymLookupWindow } from "@/lib/health/healthSave";
import { getUserToday } from "@/lib/time/server";
import { makeActivitySchema, makeImportBatchSchema } from "@/lib/validation/activity";
import { idSchema } from "@/lib/validation/workout";

export type ActionResult = { ok: true } | { ok: false; error: string; fieldErrors?: Record<string, string> };
export type ImportResult =
  | { ok: true; workoutsAdded: number; daysOfEnergy: number; weighInsAdded: number }
  | { ok: false; error: string };

type Supabase = Awaited<ReturnType<typeof requireUser>>["supabase"];

/** Latest weigh-in, else the plan's starting weight; null if neither exists. */
async function currentWeightKg(supabase: Supabase): Promise<number | null> {
  const { data: w } = await supabase.from("body_metrics").select("weight_kg").order("measured_on", { ascending: false }).limit(1).maybeSingle();
  if (w) return Number(w.weight_kg);
  const { data: p } = await supabase.from("plans").select("start_weight_kg").order("version", { ascending: false }).limit(1).maybeSingle();
  return p ? Number(p.start_weight_kg) : null;
}

function failed(step: string, code: string | undefined) {
  console.error(`[activity] ${step} failed`, code ?? "unknown");
  return { ok: false as const, error: "Couldn't save that. Please try again." };
}

/** Logs a manual activity. Unless the user gives calories from a device, the server estimates them from METs. */
export async function addActivity(input: unknown): Promise<ActionResult> {
  const { supabase, userId } = await requireUser();
  const parsed = makeActivitySchema(await getUserToday()).safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    return { ok: false, error: "Please check the highlighted fields.", fieldErrors };
  }
  const v = parsed.data;
  const met = metFor(v.type, v.intensity);

  let calories = v.caloriesOverride;
  if (calories === null) {
    const kg = await currentWeightKg(supabase);
    if (kg === null) return { ok: false, error: "Log your weight first so calories can be estimated." };
    calories = estimateActivityKcal(met, kg, v.durationMin);
  }

  const { error } = await supabase.from("activity_logs").insert({
    user_id: userId,
    performed_on: v.date,
    type: v.type,
    intensity: v.intensity,
    duration_min: v.durationMin,
    met,
    calories,
    calories_estimated: v.caloriesOverride === null,
    source: "manual",
  });
  return error ? failed("addActivity", error.code) : { ok: true };
}

export async function deleteActivity(input: unknown): Promise<ActionResult> {
  const { supabase } = await requireUser();
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Unknown entry." };
  const { error } = await supabase.from("activity_logs").delete().eq("id", parsed.data.id);
  return error ? failed("deleteActivity", error.code) : { ok: true };
}

/**
 * One batch of an Apple Health import (parsed on the user's device). Safe to repeat:
 * workouts are skipped if already imported, daily energy is updated, and weigh-ins never
 * overwrite one that already exists for that day.
 */
export async function importHealthBatch(input: unknown): Promise<ImportResult> {
  const { supabase, userId } = await requireUser();
  const parsed = makeImportBatchSchema(await getUserToday()).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Some imported data didn't look right, so this batch was skipped." };
  const b = parsed.data;

  // Phase 16: a strength workout at a gym session's time is that session, saved to Health by the watch app or the
  // FitPlan Sync Shortcut (whose source isn't "FitPlan"): leave it out so it's never counted twice.
  const gym = await gymSessionStarts(supabase, b.workouts);
  if (!gym.ok) return failed("import.gymSessions", gym.code);
  const workouts = dropGymOverlaps(b.workouts, gym.starts);

  let workoutsAdded = 0;
  if (workouts.length) {
    const needsEstimate = workouts.some((w) => w.calories === null);
    const kg = needsEstimate ? await currentWeightKg(supabase) : null;
    const rows = workouts.map((w) => {
      const met = metFor(w.type, "moderate");
      const estimated = w.calories === null;
      return {
        user_id: userId,
        performed_on: w.performedOn,
        started_at: w.startedAt,
        type: w.type,
        name: w.name,
        duration_min: w.durationMin,
        calories: estimated ? (kg ? estimateActivityKcal(met, kg, w.durationMin) : 0) : w.calories!,
        calories_estimated: estimated,
        met: estimated ? met : null,
        source: "apple_health_import",
        external_id: w.externalId,
      };
    });
    const { data, error } = await supabase
      .from("activity_logs")
      .upsert(rows, { onConflict: "user_id,external_id", ignoreDuplicates: true })
      .select("id");
    if (error) return failed("import.workouts", error.code);
    workoutsAdded = data?.length ?? 0;
  }

  if (b.dailyEnergy.length) {
    const { error } = await supabase.from("daily_energy").upsert(
      b.dailyEnergy.map((d) => ({ user_id: userId, logged_on: d.date, source: "apple_health_import", active_kcal: d.activeKcal, updated_at: new Date().toISOString() })),
      { onConflict: "user_id,logged_on,source" },
    );
    if (error) return failed("import.energy", error.code);
  }

  let weighInsAdded = 0;
  if (b.weighIns.length) {
    const { data, error } = await supabase
      .from("body_metrics")
      .upsert(
        b.weighIns.map((w) => ({ user_id: userId, measured_on: w.date, weight_kg: w.weightKg, source: "apple_health_import" })),
        { onConflict: "user_id,measured_on", ignoreDuplicates: true },
      )
      .select("id");
    if (error) return failed("import.weighIns", error.code);
    weighInsAdded = data?.length ?? 0;
  }

  return { ok: true, workoutsAdded, daysOfEnergy: b.dailyEnergy.length, weighInsAdded };
}

/** Start times of the user's gym sessions near a batch's strength workouts (RLS keeps it to their own rows). */
async function gymSessionStarts(
  supabase: Supabase,
  workouts: readonly { type: string; startedAt: string }[],
): Promise<{ ok: true; starts: string[] } | { ok: false; code: string | undefined }> {
  const window = gymLookupWindow(workouts);
  if (!window) return { ok: true, starts: [] };
  const starts: string[] = [];
  const PAGE = 1000; // Supabase returns at most 1,000 rows a request
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("workout_logs")
      .select("started_at")
      .gte("started_at", window.from)
      .lte("started_at", window.to)
      .order("started_at")
      .range(from, from + PAGE - 1);
    if (error) return { ok: false, code: error.code };
    for (const r of data ?? []) if (r.started_at) starts.push(r.started_at);
    if (!data || data.length < PAGE) return { ok: true, starts };
  }
}
