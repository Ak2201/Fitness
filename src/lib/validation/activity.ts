import { z } from "zod";
import { ACTIVITY_TYPES, INTENSITIES } from "@/lib/activity/met";
import { addDays } from "@/lib/nutrition";

/** Activity and import data: the past two years, up to tomorrow (time zones). */
function dateInRange(today: string) {
  const min = addDays(today, -730);
  const max = addDays(today, 1);
  return z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date")
    .refine((d) => d >= min && d <= max, "Pick a date in the last two years");
}

export function makeActivitySchema(today: string) {
  return z.object({
    date: dateInRange(today),
    type: z.enum(ACTIVITY_TYPES, { error: "Choose an activity" }),
    intensity: z.enum(INTENSITIES, { error: "Choose an intensity" }),
    durationMin: z.number({ error: "Enter minutes" }).positive("Enter minutes").max(1440, "That's more than a day"),
    /** Calories from a watch or machine; null = let the app estimate. */
    caloriesOverride: z.number().min(0).max(5000, "That's over 5,000 kcal").nullable(),
  });
}
export type ActivityInput = z.infer<ReturnType<typeof makeActivitySchema>>;

export const MAX_BATCH = 500;

export function makeImportBatchSchema(today: string) {
  const date = dateInRange(today);
  return z
    .object({
      dailyEnergy: z.array(z.object({ date, activeKcal: z.number().min(0).max(10000) })).max(MAX_BATCH),
      workouts: z
        .array(
          z.object({
            externalId: z.string().regex(/^ah-[0-9a-f]{16}$/),
            performedOn: date,
            startedAt: z.iso.datetime(),
            type: z.enum(ACTIVITY_TYPES),
            name: z.string().trim().min(1).max(60),
            durationMin: z.number().positive().max(1440),
            calories: z.number().min(0).max(5000).nullable(),
          }),
        )
        .max(MAX_BATCH),
      weighIns: z.array(z.object({ date, weightKg: z.number().min(25).max(350) })).max(MAX_BATCH),
    })
    .refine((b) => b.dailyEnergy.length + b.workouts.length + b.weighIns.length > 0, "Nothing to import");
}
export type ImportBatch = z.infer<ReturnType<typeof makeImportBatchSchema>>;
