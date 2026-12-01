import { z } from "zod";
import { REMINDER_KINDS } from "@/lib/reminders/messages";

function validTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** "HH:MM" between 04:00 and 23:00, or empty/absent for off. */
const time = z
  .union([z.literal(""), z.null(), z.undefined(), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time like 08:30")])
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || (v >= "04:00" && v <= "23:00"), "Pick a time between 04:00 and 23:00");

export const reminderSettingsSchema = z.object({
  timezone: z.string().min(1).max(64).refine(validTimeZone, "Unknown time zone"),
  breakfast: time,
  lunch: time,
  dinner: time,
  weighIn: time,
  gym: time,
});
export type ReminderSettingsInput = z.infer<typeof reminderSettingsSchema>;

const endpoint = z.string().url().max(1000).regex(/^https:\/\//, "Push endpoints must use https");
const p256dh = z.string().min(20).max(200).regex(/^[A-Za-z0-9_-]+=*$/);
const auth = z.string().min(10).max(100).regex(/^[A-Za-z0-9_-]+=*$/);

/** PushSubscription.toJSON() from the browser. */
export const subscriptionSchema = z.object({ endpoint, keys: z.object({ p256dh, auth }) });
export const endpointSchema = z.object({ endpoint });

/** What the database job POSTs to /api/cron/reminders. */
export const dispatchBodySchema = z.object({
  reminders: z.array(z.object({ kind: z.enum(REMINDER_KINDS), endpoint, p256dh, auth })).max(1000),
});
