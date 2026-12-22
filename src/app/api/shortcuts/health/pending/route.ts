import { NextResponse } from "next/server";
import { toHealthWorkouts } from "@/lib/health/healthSave";
import { fromDbError, handleShortcut, reply } from "@/lib/shortcuts/route.server";
import { healthPendingSchema, pendingRowsSchema } from "@/lib/validation/healthSave";

/**
 * Workouts logged on the phone (finished in the last 3 days, not from the watch or an import) that the
 * "FitPlan Sync" Shortcut should save to Apple Health with "Log Workout". POST may send `weightKg` from Health
 * for a closer energy estimate; GET uses the 70 kg default. Only what Log Workout needs is returned.
 */
async function pending(request: Request) {
  return handleShortcut(request, healthPendingSchema, async (v, { db, tokenHash }) => {
    const { data, error } = await db.rpc("shortcut_health_pending", { p_token_hash: tokenHash });
    const failed = fromDbError(error);
    if (failed) return failed;
    const rows = pendingRowsSchema.safeParse(data ?? []);
    if (!rows.success) return reply(500, "Something went wrong.");
    const workouts = toHealthWorkouts(rows.data, v.weightKg ?? null);
    const n = workouts.length;
    const message = n === 0 ? "Nothing new to save to Apple Health." : `${n} ${n === 1 ? "workout" : "workouts"} to save to Apple Health.`;
    return NextResponse.json({ ok: true, message, count: n, workouts }, { headers: { "cache-control": "no-store" } });
  });
}

export const GET = pending;
export const POST = pending;
