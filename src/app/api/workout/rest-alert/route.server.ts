import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { json } from "@/lib/food/api";
import { clearRestAlert, isOwnPushEndpoint, upsertRestAlert } from "@/lib/rest-alerts/store.server";
import { restAlertScheduleSchema } from "@/lib/rest-alerts/validation";
import { getWorkoutSettings } from "@/lib/workouts/settingsQueries";
import type { Database } from "@/types/database";

type User = { supabase: SupabaseClient<Database>; userId: string } | null;

/**
 * PUT { seconds, endpoint? } sets the rest-over alert for `seconds` from now (server clock), sent only to the device
 * whose push endpoint is given (it must be one of the user's subscriptions) or to every device without one; DELETE
 * removes it. A small route
 * rather than a Server Action because actions run one at a time per tab: a slow alert call on bad gym signal must
 * never hold up saving the next set. Only JSON is accepted (no cross-site form posts); the setting is re-checked here.
 */
export async function handleRestAlert(request: Request, user: User): Promise<Response> {
  if (!user) return json({ error: "Sign in first." }, 401);
  if (request.method === "DELETE") {
    return (await clearRestAlert(user.supabase, user.userId)) ? json({ ok: true }) : json({ error: "Couldn't clear the alert." }, 500);
  }
  if (request.method !== "PUT") return json({ error: "Method not allowed" }, 405);
  if (!(request.headers.get("content-type") ?? "").startsWith("application/json")) return json({ error: "Send JSON." }, 415);

  const parsed = restAlertScheduleSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: "Invalid rest alert." }, 400);
  // Only one of the user's own subscriptions can be targeted; anything else (expired, someone else's) falls back to all
  // of the user's devices rather than losing the alert.
  const sent = parsed.data.endpoint ?? null;
  const endpoint = sent !== null && (await isOwnPushEndpoint(user.supabase, user.userId, sent)) ? sent : null;

  const settings = await getWorkoutSettings(user.supabase, user.userId);
  if (!settings.restAlertPush) {
    await clearRestAlert(user.supabase, user.userId);
    return json({ error: "Rest alerts are off in Workout settings." }, 409);
  }
  return (await upsertRestAlert(user.supabase, user.userId, parsed.data.seconds, endpoint))
    ? json({ ok: true })
    : json({ error: "Couldn't set the alert." }, 500);
}
