import { z } from "zod";
import { addDays } from "@/lib/nutrition";
import { MEASUREMENT_SITES } from "@/lib/progress/measurements";

function pastDate(today: string) {
  const min = addDays(today, -730);
  const max = addDays(today, 1);
  return z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date")
    .refine((d) => d >= min && d <= max, "Pick a date in the last two years");
}

const RANGES: Record<(typeof MEASUREMENT_SITES)[number], [number, number]> = {
  waist: [30, 250],
  chest: [40, 250],
  hips: [40, 250],
  arm: [10, 100],
  thigh: [20, 150],
  neck: [20, 80],
};
const cm = (site: keyof typeof RANGES) =>
  z
    .number()
    .min(RANGES[site][0], `${RANGES[site][0]}–${RANGES[site][1]} cm`)
    .max(RANGES[site][1], `${RANGES[site][0]}–${RANGES[site][1]} cm`)
    .nullable()
    .optional()
    .transform((v) => (v === undefined || v === null ? null : Math.round(v * 10) / 10));

export function makeMeasurementsSchema(today: string) {
  return z
    .object({
      date: pastDate(today),
      waist: cm("waist"),
      chest: cm("chest"),
      hips: cm("hips"),
      arm: cm("arm"),
      thigh: cm("thigh"),
      neck: cm("neck"),
    })
    .refine((v) => MEASUREMENT_SITES.some((s) => v[s] !== null), { message: "Enter at least one measurement", path: ["waist"] });
}
export type MeasurementsInput = z.infer<ReturnType<typeof makeMeasurementsSchema>>;

export const PHOTO_POSES = ["front", "side", "back"] as const;

/** A photo the browser already uploaded to <user id>/<uuid>.jpg; recorded after checking the file exists. */
export function makePhotoSchema(today: string) {
  return z.object({
    path: z.string().regex(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|webp)$/, "Unexpected file name"),
    takenOn: pastDate(today),
    pose: z.enum(PHOTO_POSES),
    width: z.number().int().min(100).max(4000),
    height: z.number().int().min(100).max(4000),
  });
}
