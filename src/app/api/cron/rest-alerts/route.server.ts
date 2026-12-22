import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { logFailure } from "@/lib/log";
import { mapLimited, secretMatches, sendPush, vapidKeys } from "@/lib/reminders/push.server";
import { REST_ALERT_MESSAGE } from "@/lib/rest-alerts/messages";
import { restAlertDispatchSchema } from "@/lib/rest-alerts/validation";
import { supabaseEnv } from "@/lib/supabase/env";

const MAX_BODY_BYTES = 500_000;
/** A rest alert is pointless a minute late: the push service drops it after this many seconds. */
export const REST_ALERT_TTL_SECONDS = 60;

/**
 * Called every 10 seconds by the database job (pg_cron → pg_net, private.dispatch_rest_alerts) with the phones whose
 * rest is over. Authenticated by the shared CRON_SECRET. Sends the fixed "Rest is over" push (no workout details),
 * then tells the database which phones no longer accept pushes. Logs counts only.
 */
export async function handleRestAlerts(request: Request): Promise<Response> {
  const header = request.headers.get("authorization");
  const given = header?.startsWith("Bearer ") ? header.slice(7) : null;
  const secret = process.env.CRON_SECRET;
  if (!secretMatches(given, secret)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const keys = vapidKeys(process.env);
  if (!keys) return NextResponse.json({ error: "Push isn't configured" }, { status: 503 });

  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return NextResponse.json({ error: "Too large" }, { status: 413 });
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = restAlertDispatchSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "Invalid body" }, { status: 400 });

  const alerts = parsed.data.alerts;
  const subject = process.env.VAPID_SUBJECT?.trim() || new URL(request.url).origin;
  const outcomes = await mapLimited(alerts, 20, (a) =>
    sendPush(a, REST_ALERT_MESSAGE, { subject, keys, ttl: REST_ALERT_TTL_SECONDS, urgency: "high" }),
  );
  const gone = alerts.filter((_, i) => outcomes[i] === "gone").map((a) => a.endpoint);

  if (gone.length) {
    const { url, key } = supabaseEnv();
    const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error } = await supabase.rpc("forget_push_subscriptions", { p_secret: secret!, p_endpoints: gone });
    if (error) logFailure("rest-alerts", "forget", error);
  }

  const count = (o: string) => outcomes.filter((x) => x === o).length;
  const result = { sent: count("sent"), gone: gone.length, failed: count("failed") };
  if (alerts.length) console.info(`[rest-alerts] sent ${result.sent}, gone ${result.gone}, failed ${result.failed}`);
  return NextResponse.json(result);
}
