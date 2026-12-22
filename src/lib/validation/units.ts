import { z } from "zod";
import { LENGTH_UNITS } from "@/lib/progress/measurements";
import { DISTANCE_UNITS, WEIGHT_UNITS } from "@/lib/units";

export const unitsSchema = z.object({
  weightUnit: z.enum(WEIGHT_UNITS, { error: "Choose kg or lb" }),
  distanceUnit: z.enum(DISTANCE_UNITS, { error: "Choose km or mi" }),
  /** Body measurements (tape): stored in cm, shown in this unit. Optional so older callers keep working. */
  lengthUnit: z.enum(LENGTH_UNITS, { error: "Choose cm or in" }).optional(),
});
export type UnitsInput = z.infer<typeof unitsSchema>;
