"use server";

import { headers } from "next/headers";
import { requireUser } from "@/lib/auth/session";
import { reminderMessage } from "@/lib/reminders/messages";
import { sendPush, vapidKeys } from "@/lib/reminders/push.server";
import { endpointSchema, reminderSettingsSchema, subscriptionSchema } from "@/lib/validation/reminders";

export type ActionResult = { ok: true; sent?: number } | { ok: false; error: string; fieldErrors?: Record<string, string> };

function invalid(issues: { path: PropertyKey[]; message: string }[]): ActionResult {
  const fieldErrors: Record<string, string> = {};
  for (const i of issues) fieldErrors[String(i.path[0] ?? "form")] ??= i.message;
  return { ok: false, error: "Please check the highlighted times.", fieldErrors };
}
const failed = (step: string, code?: string): ActionResult => {
  console.error(`[reminders] ${step} failed`, code ?? "unknown");
  return { ok: false, error: "Couldn't save that. Please try again." };
};

export async function saveReminderSettings(input: unknown): Promise<ActionResult> {
  const parsed = reminderSettingsSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { supabase, userId } = await requireUser();
  const v = parsed.data;
  const { error } = await supabase.from("reminder_settings").upsert({
    user_id: userId,
    timezone: v.timezone,
    breakfast_at: v.breakfast,
    lunch_at: v.lunch,
    dinner_at: v.dinner,
    weigh_in_at: v.weighIn,
    gym_at: v.gym,
  });
  return error ? failed("saveReminderSettings", error.code) : { ok: true };
}

/** Stores this phone's push subscription for the signed-in user (moving it from anyone who used it before). */
export async function savePushSubscription(input: unknown): Promise<ActionResult> {
  const parsed = subscriptionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "This browser sent an unexpected subscription." };
  const { supabase } = await requireUser();
  const { endpoint, keys } = parsed.data;
  const { error } = await supabase.rpc("claim_push_subscription", { p_endpoint: endpoint, p_p256dh: keys.p256dh, p_auth: keys.auth });
  return error ? failed("savePushSubscription", error.code) : { ok: true };
}

export async function removePushSubscription(input: unknown): Promise<ActionResult> {
  const parsed = endpointSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Unknown subscription." };
  const { supabase } = await requireUser();
  const { error } = await supabase.from("push_subscriptions").delete().eq("endpoint", parsed.data.endpoint);
  return error ? failed("removePushSubscription", error.code) : { ok: true };
}

/** Sends a test notification to every phone this user has turned reminders on for. */
export async function sendTestReminder(): Promise<ActionResult> {
  const keys = vapidKeys(process.env);
  if (!keys) return { ok: false, error: "Reminders aren't set up on the server yet." };
  const { supabase } = await requireUser();
  const { data: subs, error } = await supabase.from("push_subscriptions").select("endpoint, p256dh, auth");
  if (error) return failed("sendTestReminder.read", error.code);
  if (!subs?.length) return { ok: false, error: "Turn on notifications on this phone first." };

  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost";
  // VAPID needs an https: or mailto: contact; the site's own address works.
  const subject = process.env.VAPID_SUBJECT?.trim() || `https://${host}`;
  const outcomes = await Promise.all(subs.map((s) => sendPush(s, reminderMessage("test"), { subject, keys })));
  const gone = subs.filter((_, i) => outcomes[i] === "gone").map((s) => s.endpoint);
  if (gone.length) await supabase.from("push_subscriptions").delete().in("endpoint", gone);
  const sent = outcomes.filter((o) => o === "sent").length;
  return sent > 0 ? { ok: true, sent } : { ok: false, error: "The notification couldn't be delivered. Try turning notifications off and on again." };
}
