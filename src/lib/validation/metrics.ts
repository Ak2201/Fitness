import { z } from "zod";
import { addDays } from "@/lib/nutrition";

/** Weigh-ins for the past two years, up to tomorrow (time zones). Same bounds as the database. */
export function makeWeighInSchema(today: string) {
  const min = addDays(today, -730);
  const max = addDays(today, 1);
  return z.object({
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date")
      .refine((d) => d >= min && d <= max, "Pick a date in the last two years"),
    weightKg: z.number({ error: "Enter your weight" }).min(25, "Weight must be at least 25 kg").max(350, "Weight must be at most 350 kg"),
    bodyFatPct: z.number().min(2, "Body fat must be 2–70%").max(70, "Body fat must be 2–70%").nullable(),
  });
}
export type WeighInInput = z.infer<ReturnType<typeof makeWeighInSchema>>;
