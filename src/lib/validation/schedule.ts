import { z } from "zod";
import { CARDIO_TYPES } from "./onboarding";

/** ISO weekday: 1 = Monday … 7 = Sunday. */
export const weekdaySchema = z.number().int().min(1).max(7);

export const daysSchema = z
  .array(weekdaySchema)
  .max(7)
  .refine((a) => new Set(a).size === a.length, "Each day only once");

export const gymDaysSchema = daysSchema.min(1, "Pick at least one gym day");

/** Days chosen per cardio type, e.g. { badminton: [6, 7] }. A type with no days is placed automatically. */
export const cardioDaysSchema = z.partialRecord(z.enum(CARDIO_TYPES), daysSchema);

/** The Schedule page form: when you can train and do each kind of cardio. */
export const scheduleSchema = z
  .object({
    gymDays: gymDaysSchema,
    cardioTypes: z
      .array(z.enum(CARDIO_TYPES))
      .max(CARDIO_TYPES.length)
      .refine((a) => new Set(a).size === a.length, "Duplicate cardio types"),
    cardioDays: cardioDaysSchema,
  })
  .superRefine((v, ctx) => {
    for (const key of Object.keys(v.cardioDays)) {
      if (!(v.cardioTypes as string[]).includes(key)) {
        ctx.addIssue({ code: "custom", path: ["cardioDays"], message: "Days were set for a cardio type that isn't selected" });
      }
    }
  });
export type ScheduleValues = z.infer<typeof scheduleSchema>;

/** Sorted, de-duplicated copy for storage. */
export const normalizeDays = (days: readonly number[]) => [...new Set(days)].sort((a, b) => a - b);
