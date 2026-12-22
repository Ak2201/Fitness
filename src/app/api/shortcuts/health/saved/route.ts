import { fromDbError, handleShortcut, reply } from "@/lib/shortcuts/route.server";
import { healthSavedSchema } from "@/lib/validation/healthSave";

/**
 * The "FitPlan Sync" Shortcut saved these workouts to Apple Health: mark them so they aren't offered again.
 * Send `{ "id": … }` right after each "Log Workout" (so a run that stops half-way never saves one twice), or `{ "ids": [...] }`.
 */
export function POST(request: Request) {
  return handleShortcut(request, healthSavedSchema, async (ids, { db, tokenHash }) => {
    const { data, error } = await db.rpc("shortcut_health_mark_saved", { p_token_hash: tokenHash, p_ids: ids });
    const failed = fromDbError(error);
    if (failed) return failed;
    const n = typeof data === "number" ? data : 0;
    return reply(200, n === 0 ? "Already marked as saved in Apple Health." : `Marked ${n} ${n === 1 ? "workout" : "workouts"} as saved in Apple Health.`);
  });
}
