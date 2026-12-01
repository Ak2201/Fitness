import { z } from "zod";
import { DISTANCE_UNITS, WEIGHT_UNITS } from "@/lib/units";

export const unitsSchema = z.object({
  weightUnit: z.enum(WEIGHT_UNITS, { error: "Choose kg or lb" }),
  distanceUnit: z.enum(DISTANCE_UNITS, { error: "Choose km or mi" }),
});
export type UnitsInput = z.infer<typeof unitsSchema>;
