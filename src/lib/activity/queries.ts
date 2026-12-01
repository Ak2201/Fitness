import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { DayInputs } from "./balance";

type Client = SupabaseClient<Database>;

/** Everything the daily balance needs for a range of dates, in a few queries. */
export async function getBalanceInputs(supabase: Client, dates: readonly string[]): Promise<DayInputs[]> {
  if (dates.length === 0) return [];
  const from = dates[0];
  const to = dates[dates.length - 1];

  const [food, energy, activities, workouts] = await Promise.all([
    supabase.from("food_logs").select("logged_on, calories").gte("logged_on", from).lte("logged_on", to),
    supabase.from("daily_energy").select("logged_on, active_kcal").gte("logged_on", from).lte("logged_on", to),
    supabase.from("activity_logs").select("performed_on, calories, source").gte("performed_on", from).lte("performed_on", to),
    supabase.from("workout_logs").select("performed_on, started_at, finished_at").gte("performed_on", from).lte("performed_on", to).not("finished_at", "is", null),
  ]);

  return dates.map((date) => {
    const foodRows = (food.data ?? []).filter((f) => f.logged_on === date);
    const energyRow = (energy.data ?? []).find((e) => e.logged_on === date);
    const acts = (activities.data ?? []).filter((a) => a.performed_on === date);
    const sessions = (workouts.data ?? []).filter((w) => w.performed_on === date);
    return {
      date,
      intakeKcal: foodRows.length ? foodRows.reduce((t, f) => t + Number(f.calories), 0) : null,
      appleActiveKcal: energyRow ? Number(energyRow.active_kcal) : null,
      manualKcal: acts.filter((a) => a.source === "manual").reduce((t, a) => t + Number(a.calories), 0),
      importedWorkoutKcal: acts.filter((a) => a.source !== "manual").reduce((t, a) => t + Number(a.calories), 0),
      strengthMinutes: sessions.reduce((t, w) => {
        const min = (Date.parse(w.finished_at!) - Date.parse(w.started_at)) / 60000;
        return t + (min > 0 && min < 300 ? min : 0); // ignore sessions left open for hours
      }, 0),
    };
  });
}

export async function getRecentActivities(supabase: Client, fromDate: string) {
  const { data } = await supabase
    .from("activity_logs")
    .select("id, performed_on, type, name, duration_min, intensity, calories, calories_estimated, source")
    .gte("performed_on", fromDate)
    .order("performed_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(200);
  return (data ?? []).map((a) => ({ ...a, duration_min: Number(a.duration_min), calories: Number(a.calories) }));
}

export async function getLatestWeightKg(supabase: Client): Promise<number | null> {
  const { data } = await supabase.from("body_metrics").select("weight_kg").order("measured_on", { ascending: false }).limit(1).maybeSingle();
  return data ? Number(data.weight_kg) : null;
}

/** For the Apple Watch & Health sync card: when data last arrived, and today's numbers. */
export async function getHealthSyncStatus(supabase: Client, today: string) {
  const [latest, todayRow, workouts] = await Promise.all([
    supabase.from("daily_energy").select("updated_at").order("updated_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("daily_energy").select("active_kcal, steps").eq("logged_on", today).maybeSingle(),
    supabase.from("activity_logs").select("id", { count: "exact", head: true }).eq("performed_on", today).eq("source", "apple_health_import"),
  ]);
  return {
    lastSyncedAt: latest.data?.updated_at ?? null,
    today: todayRow.data ? { activeKcal: Number(todayRow.data.active_kcal), steps: todayRow.data.steps } : null,
    workoutsToday: workouts.count ?? 0,
  };
}
