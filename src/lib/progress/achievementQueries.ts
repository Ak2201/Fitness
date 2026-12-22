import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_WATER_GOAL_ML } from "@/lib/food/water";
import { getLatestPlan } from "@/lib/plans/queries";
import { dateInZone } from "@/lib/time/zone";
import { getStatsData } from "@/lib/workouts/statsQueries";
import type { Database } from "@/types/database";
import { achievements, goalStartedAt, type Achievement } from "./achievements";

type Client = SupabaseClient<Database>;

/** Supabase returns at most 1,000 rows a request, so long histories are read page by page. */
const PAGE = 1000;
const MAX_ROWS = 20_000;

async function allPages<T>(fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < MAX_ROWS; from += PAGE) {
    const { data, error } = await fetchPage(from, from + PAGE - 1);
    if (error || !data) break;
    out.push(...data);
    if (data.length < PAGE) break;
  }
  return out;
}

/** Loads the history badges need (RLS keeps it to the signed-in user) and works them out. */
export async function getAchievements(supabase: Client, userId: string, today: string, timeZone: string | undefined): Promise<Achievement[]> {
  const [stats, foodRows, waterRows, profile, fastRows, photo, plan, versions] = await Promise.all([
    getStatsData(supabase),
    allPages((a, b) => supabase.from("food_logs").select("logged_on").order("logged_on").order("id").range(a, b)),
    allPages((a, b) => supabase.from("water_logs").select("logged_on, ml").order("logged_on").order("id").range(a, b)),
    supabase.from("profiles").select("water_goal_ml").eq("id", userId).maybeSingle(),
    allPages((a, b) => supabase.from("fasting_logs").select("started_at, ended_at, goal_hours").not("ended_at", "is", null).order("started_at").order("id").range(a, b)),
    supabase.from("progress_photos").select("taken_on").order("taken_on").limit(1).maybeSingle(),
    getLatestPlan(supabase, userId),
    supabase.from("plans").select("version, created_at, start_weight_kg, target_weight_kg").eq("user_id", userId).order("version", { ascending: false }).limit(200),
  ]);

  // Schedule changes and calorie adjustments make new plan versions with the same goal; count from the first.
  const startedAt = goalStartedAt(
    (versions.data ?? []).map((p) => ({
      version: p.version,
      createdAt: p.created_at,
      startKg: Number(p.start_weight_kg),
      targetKg: p.target_weight_kg === null ? null : Number(p.target_weight_kg),
    })),
  );
  const planStart = plan ? dateInZone(new Date(startedAt ?? plan.created_at), timeZone) : null;
  const weighIns =
    plan && planStart
      ? await allPages((a, b) => supabase.from("body_metrics").select("measured_on, weight_kg").gte("measured_on", planStart).order("measured_on").order("id").range(a, b))
      : [];

  return achievements({
    today,
    timeZone,
    workouts: stats.workouts,
    sets: stats.sets,
    lookup: stats.lookup,
    foodDates: foodRows.map((f) => f.logged_on),
    water: waterRows.map((w) => ({ date: w.logged_on, ml: w.ml })),
    waterGoalMl: profile.data?.water_goal_ml ?? DEFAULT_WATER_GOAL_ML,
    fasts: fastRows.map((f) => ({ startedAt: f.started_at, endedAt: f.ended_at, goalHours: Number(f.goal_hours) })),
    photoDates: photo.data ? [photo.data.taken_on] : [],
    weight:
      plan && planStart
        ? {
            goal: plan.goal,
            startKg: Number(plan.start_weight_kg),
            targetKg: plan.target_weight_kg === null ? null : Number(plan.target_weight_kg),
            planStart,
            weighIns: weighIns.map((w) => ({ date: w.measured_on, weightKg: Number(w.weight_kg) })),
          }
        : null,
  });
}
