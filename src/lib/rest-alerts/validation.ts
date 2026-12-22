import { z } from "zod";
import { dispatchBodySchema } from "@/lib/validation/reminders";
import { REST_ALERT_MAX_SECONDS } from "./schedule";

/** PUT /api/workout/rest-alert: only how long until rest ends; the server works out the time. */
export const restAlertScheduleSchema = z.strictObject({
  seconds: z.number().int().min(1).max(REST_ALERT_MAX_SECONDS),
});

/** Same endpoint/key rules as the reminders dispatch (https endpoints, base64url keys). */
const pushTarget = dispatchBodySchema.shape.reminders.element.pick({ endpoint: true, p256dh: true, auth: true });

/** What the database job (private.dispatch_rest_alerts) POSTs to /api/cron/rest-alerts. */
export const restAlertDispatchSchema = z.strictObject({
  alerts: z.array(pushTarget).max(500),
});
