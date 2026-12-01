import { addDays } from "@/lib/nutrition";

/** Body measurements in cm. The scale is one signal; the tape shows fat loss when weight stalls. */
export const MEASUREMENT_SITES = ["waist", "chest", "hips", "arm", "thigh", "neck"] as const;
export type MeasurementSite = (typeof MEASUREMENT_SITES)[number];
export const SITE_LABELS: Record<MeasurementSite, string> = {
  waist: "Waist",
  chest: "Chest",
  hips: "Hips",
  arm: "Arm",
  thigh: "Thigh",
  neck: "Neck",
};
export const SITE_HINTS: Record<MeasurementSite, string> = {
  waist: "at the belly button, relaxed",
  chest: "around the nipples, arms down",
  hips: "widest point of the hips",
  arm: "flexed, widest point",
  thigh: "widest point, standing",
  neck: "just below the Adam's apple",
};

export type MeasurementRow = { date: string } & Record<MeasurementSite, number | null>;

export interface SiteSummary {
  site: MeasurementSite;
  latest: { date: string; cm: number };
  /** Change since the first measurement (null with only one). */
  sinceStart: number | null;
  /** Change since the last measurement at least 28 days ago (null if none that old). */
  since4Weeks: number | null;
  points: { date: string; cm: number }[];
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export function measurementSummary(rows: readonly MeasurementRow[], today: string): SiteSummary[] {
  const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date));
  const cutoff = addDays(today, -28);
  return MEASUREMENT_SITES.flatMap((site) => {
    const points = sorted.flatMap((r) => (r[site] === null ? [] : [{ date: r.date, cm: Number(r[site]) }]));
    if (points.length === 0) return [];
    const latest = points[points.length - 1];
    const old = [...points].reverse().find((p) => p.date <= cutoff);
    return [
      {
        site,
        latest,
        sinceStart: points.length > 1 ? round1(latest.cm - points[0].cm) : null,
        since4Weeks: old && old !== latest ? round1(latest.cm - old.cm) : null,
        points,
      },
    ];
  });
}
