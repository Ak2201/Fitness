import { z } from "zod";
import { addDays } from "@/lib/nutrition";
import { bodyWeightInputToKg } from "@/lib/units";

/** Weigh-ins for the past two years, up to tomorrow (time zones). Same bounds as the database. */
export function makeWeighInSchema(today: string) {
  const min = addDays(today, -730);
  const max = addDays(today, 1);
  // The form may send what was typed in the user's unit ({ weight, unit }); it's converted to kg here, on the server.
  return z.preprocess(
    (raw) => {
      if (!raw || typeof raw !== "object" || !("unit" in raw) || !("weight" in raw)) return raw;
      const { weight, unit, ...rest } = raw as { weight: unknown; unit: unknown };
      if (unit !== "kg" && unit !== "lb") return { ...rest, weightKg: "bad unit" };
      return { ...rest, weightKg: typeof weight === "number" && Number.isFinite(weight) ? bodyWeightInputToKg(weight, unit) : weight };
    },
    weighInObject(min, max),
  );
}

function weighInObject(min: string, max: string) {
  return z.object({
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date")
      .refine((d) => d >= min && d <= max, "Pick a date in the last two years"),
    weightKg: z.number({ error: "Enter your weight" }).min(25, "Weight must be at least 25 kg (55 lb)").max(350, "Weight must be at most 350 kg (772 lb)"),
    bodyFatPct: z.number().min(2, "Body fat must be 2–70%").max(70, "Body fat must be 2–70%").nullable(),
  });
}
export type WeighInInput = z.infer<ReturnType<typeof makeWeighInSchema>>;
