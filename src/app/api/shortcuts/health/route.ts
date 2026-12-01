import { fromDbError, handleShortcut, reply } from "@/lib/shortcuts/route.server";
import { shortcutHealthSchema } from "@/lib/validation/shortcuts";

/**
 * Daily Apple Health sync from an iPhone Shortcut automation: the day's active energy (replaced on
 * each run, so running it twice is fine) and the latest weight from Health (kept only if you didn't
 * log one yourself that day). Workouts aren't needed: Apple's active energy already includes them.
 */
export function POST(request: Request) {
  return handleShortcut(request, shortcutHealthSchema, async (v, { db, tokenHash, today }) => {
    const date = v.date ?? (await today());
    const kcal = v.activeKcal === null ? null : Math.round(v.activeKcal * 10) / 10;
    const kg = v.weightKg === null ? null : Math.round(v.weightKg * 100) / 100;
    // The SQL function accepts null for either value; the generated types just can't express it.
    const { data, error } = await db.rpc("shortcut_health_day", {
      p_token_hash: tokenHash,
      p_date: date,
      p_active_kcal: kcal as number,
      p_weight_kg: kg as number,
    });
    const failed = fromDbError(error);
    if (failed) return failed;
    const r = data as { energy: boolean; weighIn: boolean };
    const parts = [r.energy ? `${Math.round(kcal!)} kcal active` : null, kg !== null ? (r.weighIn ? `${kg} kg` : "weight already logged") : null].filter(Boolean);
    return reply(200, `Synced ${date}: ${parts.join(", ")}.`);
  });
}
