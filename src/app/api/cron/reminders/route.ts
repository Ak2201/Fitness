import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { reminderMessage } from "@/lib/reminders/messages";
import { mapLimited, secretMatches, sendPush, vapidKeys } from "@/lib/reminders/push.server";
import { supabaseEnv } from "@/lib/supabase/env";
import { dispatchBodySchema } from "@/lib/validation/reminders";

const MAX_BODY_BYTES = 1_000_000;

/**
 * Called every 15 minutes by the database job (pg_cron → pg_net) with the reminders that are due.
 * Authenticated by the shared CRON_SECRET. Sends the pushes, then tells the database which phones
 * no longer accept them. Logs counts only.
 */
export async function POST(request: Request) {
  const header = request.headers.get("authorization");
  const given = header?.startsWith("Bearer ") ? header.slice(7) : null;
  const secret = process.env.CRON_SECRET;
  if (!secretMatches(given, secret)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const keys = vapidKeys(process.env);
  if (!keys) return NextResponse.json({ error: "Reminders aren't configured" }, { status: 503 });

  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return NextResponse.json({ error: "Too large" }, { status: 413 });
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = dispatchBodySchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "Invalid body" }, { status: 400 });

  const subject = process.env.VAPID_SUBJECT?.trim() || new URL(request.url).origin;
  const outcomes = await mapLimited(parsed.data.reminders, 20, (r) => sendPush(r, reminderMessage(r.kind), { subject, keys }));
  const gone = parsed.data.reminders.filter((_, i) => outcomes[i] === "gone").map((r) => r.endpoint);

  if (gone.length) {
    const { url, key } = supabaseEnv();
    const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error } = await supabase.rpc("forget_push_subscriptions", { p_secret: secret!, p_endpoints: gone });
    if (error) console.error("[reminders] forget failed", error.code);
  }

  const count = (o: string) => outcomes.filter((x) => x === o).length;
  const result = { sent: count("sent"), gone: gone.length, failed: count("failed") };
  console.info(`[reminders] sent ${result.sent}, gone ${result.gone}, failed ${result.failed}`);
  return NextResponse.json(result);
}
