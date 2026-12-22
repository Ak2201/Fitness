import { z } from "zod";
import { addDays } from "@/lib/nutrition";
import { LENGTH_UNITS, lengthInputToCm, lengthRange, MEASUREMENT_SITES, SITE_RANGES_CM, type MeasurementSite } from "@/lib/progress/measurements";

function pastDate(today: string) {
  const min = addDays(today, -730);
  const max = addDays(today, 1);
  return z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date")
    .refine((d) => d >= min && d <= max, "Pick a date in the last two years");
}

const siteValue = z.number({ error: "Enter a number" }).finite().nullable().optional();

/**
 * The day's tape measurements. The form sends what was typed in the user's unit (`unit`: cm or in, default cm);
 * values are converted to cm (0.1) here, on the server, and checked against plausible ranges in cm.
 * Range errors are worded in the unit the user typed in.
 */
export function makeMeasurementsSchema(today: string) {
  return z
    .object({
      date: pastDate(today),
      unit: z.enum(LENGTH_UNITS, { error: "Choose cm or in" }).optional(),
      waist: siteValue,
      chest: siteValue,
      hips: siteValue,
      arm: siteValue,
      thigh: siteValue,
      neck: siteValue,
      shoulders: siteValue,
      forearm: siteValue,
      calf: siteValue,
    })
    .transform((v, ctx) => {
      const unit = v.unit ?? "cm";
      const out = { date: v.date } as { date: string } & Record<MeasurementSite, number | null>;
      for (const site of MEASUREMENT_SITES) {
        const raw = v[site];
        if (raw === undefined || raw === null) {
          out[site] = null;
          continue;
        }
        const cm = lengthInputToCm(raw, unit);
        const [lo, hi] = SITE_RANGES_CM[site];
        if (cm < lo || cm > hi) {
          const [a, b] = lengthRange(site, unit);
          ctx.addIssue({ code: "custom", path: [site], message: `${a}–${b} ${unit}` });
        }
        out[site] = cm;
      }
      if (MEASUREMENT_SITES.every((s) => out[s] === null)) ctx.addIssue({ code: "custom", path: ["waist"], message: "Enter at least one measurement" });
      return out;
    });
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
