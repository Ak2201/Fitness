import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

type Client = SupabaseClient<Database>;
type Table = keyof Database["public"]["Tables"];

/**
 * What "Download my data" includes, and the column that gives each table a stable order for paging.
 * Left out on purpose: access_tokens and push_subscriptions (secrets), and library rows that aren't yours.
 */
export const EXPORT_TABLES: { table: Table; order: string; filter?: "own_exercises" }[] = [
  { table: "profiles", order: "id" },
  { table: "plans", order: "version" },
  { table: "training_schedule", order: "user_id" },
  { table: "body_metrics", order: "measured_on" },
  { table: "body_measurements", order: "measured_on" },
  { table: "progress_photos", order: "taken_on" },
  { table: "food_logs", order: "created_at" },
  { table: "custom_foods", order: "created_at" },
  { table: "water_logs", order: "created_at" },
  { table: "fasting_logs", order: "started_at" },
  { table: "saved_meals", order: "created_at" },
  { table: "workout_logs", order: "started_at" },
  { table: "workout_exercises", order: "id" },
  { table: "workout_sets", order: "id" },
  { table: "workout_photos", order: "created_at" },
  { table: "exercises", order: "slug", filter: "own_exercises" },
  { table: "exercise_prefs", order: "exercise_slug" },
  { table: "routine_folders", order: "created_at" },
  { table: "routines", order: "created_at" },
  { table: "routine_exercises", order: "id" },
  { table: "activity_logs", order: "created_at" },
  { table: "daily_energy", order: "logged_on" },
  { table: "goal_projections", order: "projected_on" },
  { table: "plan_adjustments", order: "created_on" },
  { table: "reminder_settings", order: "user_id" },
  { table: "reminder_log", order: "local_date" },
  { table: "ai_usage", order: "created_at" },
];

const PAGE = 1000; // Supabase's per-request row limit
const MAX_ROWS = 50_000; // per table; far beyond years of daily use

/** Every row of a table the signed-in user can see (RLS limits it to theirs), in pages of 1,000. */
export async function fetchAllRows(supabase: Client, spec: (typeof EXPORT_TABLES)[number]): Promise<Record<string, unknown>[]> {
  const rows: Record<string, unknown>[] = [];
  for (let from = 0; from < MAX_ROWS; from += PAGE) {
    let q = supabase.from(spec.table).select("*").order(spec.order, { ascending: true }).range(from, from + PAGE - 1);
    if (spec.filter === "own_exercises") q = q.not("user_id", "is", null);
    const { data, error } = await q;
    if (error) throw new Error(`export ${spec.table} failed (${error.code})`);
    rows.push(...((data ?? []) as Record<string, unknown>[]));
    if (!data || data.length < PAGE) break;
  }
  return rows;
}
