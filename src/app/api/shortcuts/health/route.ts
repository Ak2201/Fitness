import { normalizeShortcutWorkouts } from "@/lib/activity/shortcutSync";
import { fromDbError, handleShortcut, reply } from "@/lib/shortcuts/route.server";
import { shortcutHealthSchema } from "@/lib/validation/shortcuts";

/**
 * Apple Health / Apple Watch sync from the "FitPlan Sync" iPhone Shortcut (run when the app opens, from
 * "Sync now", or on a timed automation). Sends the day's active energy and steps (replaced on each run, so
 * running it often is fine), the latest weight (kept only if you didn't log one yourself that day), and the
 * day's workouts (each added once). Imported workouts never add calories on top of Apple's active energy:
 * the daily balance already handles that (src/lib/activity/balance.ts).
 */
export function POST(request: Request) {
  return handleShortcut(request, shortcutHealthSchema, async (v, { db, tokenHash, today, timeZone }) => {
    const date = v.date ?? (await today());
    const kcal = v.activeKcal === null ? null : Math.round(v.activeKcal * 10) / 10;
    const kg = v.weightKg === null ? null : Math.round(v.weightKg * 100) / 100;
    const { rows, skipped } = v.workouts.length ? normalizeShortcutWorkouts(v.workouts, await timeZone()) : { rows: [], skipped: 0 };
    // The SQL function accepts null for the optional values; the generated types just can't express it.
    const { data, error } = await db.rpc("shortcut_health_sync", {
      p_token_hash: tokenHash,
      p_date: date,
      p_active_kcal: kcal as number,
      p_weight_kg: kg as number,
      p_steps: (kcal === null ? null : v.steps) as number,
      p_workouts: rows.map((r) => ({ ...r })),
    });
    const failed = fromDbError(error);
    if (failed) return failed;
    const r = data as { energy: boolean; weighIn: boolean; workoutsAdded: number };
    const parts = [
      r.energy ? `${Math.round(kcal!)} kcal active` : null,
      r.energy && v.steps !== null ? `${v.steps.toLocaleString("en-GB")} steps` : null,
      kg !== null ? (r.weighIn ? `${kg} kg` : "weight already logged") : null,
      v.workouts.length ? `${r.workoutsAdded} new ${r.workoutsAdded === 1 ? "workout" : "workouts"}` : null,
      skipped ? `${skipped} workout${skipped === 1 ? "" : "s"} skipped (unreadable start date)` : null,
    ].filter(Boolean);
    return reply(200, `Synced ${date}: ${parts.join(", ")}.`);
  });
}
