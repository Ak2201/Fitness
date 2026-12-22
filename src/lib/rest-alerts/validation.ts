import { z } from "zod";
import { dispatchBodySchema, endpointSchema } from "@/lib/validation/reminders";
import { REST_ALERT_MAX_SECONDS } from "./schedule";

/**
 * PUT /api/workout/rest-alert: how long until rest ends (the server works out the time) and, optionally, this
 * browser's push endpoint (https, ≤ 1000 chars) so only this device is alerted. The server checks the endpoint is one
 * of the user's own push subscriptions.
 */
export const restAlertScheduleSchema = z.strictObject({
  seconds: z.number().int().min(1).max(REST_ALERT_MAX_SECONDS),
  endpoint: endpointSchema.shape.endpoint.optional(),
});

/** Same endpoint/key rules as the reminders dispatch (https endpoints, base64url keys). */
const pushTarget = dispatchBodySchema.shape.reminders.element.pick({ endpoint: true, p256dh: true, auth: true });

/** What the database job (private.dispatch_rest_alerts) POSTs to /api/cron/rest-alerts. */
export const restAlertDispatchSchema = z.strictObject({
  alerts: z.array(pushTarget).max(500),
});
