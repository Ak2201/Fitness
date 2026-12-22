import { z } from "zod";
import { MAX_BACKDATE_HOURS, MAX_FAST_HOURS, MAX_GOAL_HOURS, MIN_GOAL_HOURS } from "@/lib/fasting/fasting";

/** Intermittent fasting inputs. Times are ISO instants; `now` is passed in so the rules are testable. */

const HOUR_MS = 3_600_000;
/** Allowed difference between the phone's clock and the server's. */
const CLOCK_SLACK_MS = 60_000;

const goalHoursSchema = z
  .number({ error: "Choose how long to fast" })
  .min(MIN_GOAL_HOURS, `At least ${MIN_GOAL_HOURS} hour`)
  .max(MAX_GOAL_HOURS, `At most ${MAX_GOAL_HOURS} hours (7 days)`)
  .refine((v) => Math.abs(v * 10 - Math.round(v * 10)) < 1e-9, "Use whole or tenth hours, like 16 or 15.5");

const instant = z.iso.datetime({ offset: true, error: "Enter a date and time" });

export function makeStartFastSchema(now: Date) {
  return z.object({
    goalHours: goalHoursSchema,
    startedAt: instant
      .refine((v) => Date.parse(v) <= now.getTime() + CLOCK_SLACK_MS, "The start can't be in the future")
      .refine((v) => Date.parse(v) >= now.getTime() - MAX_BACKDATE_HOURS * HOUR_MS, `You can go back up to ${MAX_BACKDATE_HOURS} hours`)
      .optional(),
  });
}

export function makeEditFastSchema(now: Date) {
  return z
    .object({
      id: z.uuid(),
      startedAt: instant,
      endedAt: instant.refine((v) => Date.parse(v) <= now.getTime() + CLOCK_SLACK_MS, "The end can't be in the future"),
    })
    .superRefine((v, ctx) => {
      const length = Date.parse(v.endedAt) - Date.parse(v.startedAt);
      if (length <= 0) ctx.addIssue({ code: "custom", path: ["endedAt"], message: "The end must be after the start" });
      else if (length > MAX_FAST_HOURS * HOUR_MS) ctx.addIssue({ code: "custom", path: ["endedAt"], message: "A fast can be at most 7 days long" });
    });
}

export const endFastSchema = z.object({ id: z.uuid() });
export const deleteFastSchema = z.object({ id: z.uuid() });
