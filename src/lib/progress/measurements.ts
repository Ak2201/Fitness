import { addDays } from "@/lib/nutrition";

/** Body measurements in cm. The scale is one signal; the tape shows fat loss when weight stalls. */
export const MEASUREMENT_SITES = ["waist", "chest", "hips", "arm", "thigh", "neck", "shoulders", "forearm", "calf"] as const;
export type MeasurementSite = (typeof MEASUREMENT_SITES)[number];
export const SITE_LABELS: Record<MeasurementSite, string> = {
  waist: "Waist",
  chest: "Chest",
  hips: "Hips",
  arm: "Arm",
  thigh: "Thigh",
  neck: "Neck",
  shoulders: "Shoulders",
  forearm: "Forearm",
  calf: "Calf",
};
export const SITE_HINTS: Record<MeasurementSite, string> = {
  waist: "at the belly button, relaxed",
  chest: "around the nipples, arms down",
  hips: "widest point of the hips",
  arm: "flexed, widest point",
  thigh: "widest point, standing",
  neck: "just below the Adam's apple",
  shoulders: "widest point, arms relaxed at your sides",
  forearm: "widest point, arm straight, hand relaxed",
  calf: "widest point, standing evenly on both feet",
};
/** Plausible values in cm; always inside the body_measurements check constraints. */
export const SITE_RANGES_CM: Record<MeasurementSite, readonly [number, number]> = {
  waist: [30, 250],
  chest: [40, 250],
  hips: [40, 250],
  arm: [10, 100],
  thigh: [20, 150],
  neck: [20, 80],
  shoulders: [50, 200],
  forearm: [10, 70],
  calf: [15, 80],
};

/**
 * Tape measurements are stored in cm (0.1 cm). `profiles.length_unit` only changes display and input.
 * Inches show to 0.1 in; 0.1 cm is finer than 0.1 in, so typed inches come back unchanged.
 */
export const LENGTH_UNITS = ["cm", "in"] as const;
export type LengthUnit = (typeof LENGTH_UNITS)[number];
export const CM_PER_IN = 2.54;

export function parseLengthUnit(v: unknown): LengthUnit {
  return v === "in" ? "in" : "cm";
}
/** A stored cm value as the number to show in the user's unit (0.1 precision). */
export function displayLength(cm: number, unit: LengthUnit): number {
  return round1(unit === "cm" ? cm : cm / CM_PER_IN);
}
/** A typed value in the user's unit → cm to store (0.1 cm). */
export function lengthInputToCm(value: number, unit: LengthUnit): number {
  return round1(unit === "cm" ? value : value * CM_PER_IN);
}
export function formatLength(cm: number, unit: LengthUnit): string {
  return `${displayLength(cm, unit)} ${unit}`;
}
/** Change between two stored values, as the difference of the values shown (so tiles and tables agree). */
export function lengthDelta(fromCm: number, toCm: number, unit: LengthUnit): number {
  return round1(displayLength(toCm, unit) - displayLength(fromCm, unit));
}
/** A site's plausible range in the user's unit, rounded inwards so both ends are accepted. */
export function lengthRange(site: MeasurementSite, unit: LengthUnit): [number, number] {
  const [lo, hi] = SITE_RANGES_CM[site];
  if (unit === "cm") return [lo, hi];
  return [Math.ceil((lo / CM_PER_IN) * 10) / 10, Math.floor((hi / CM_PER_IN) * 10) / 10];
}

export type MeasurementRow = { date: string } & Record<MeasurementSite, number | null>;

export interface SiteSummary {
  site: MeasurementSite;
  latest: { date: string; cm: number };
  /** Change since the first measurement (null with only one). */
  sinceStart: number | null;
  /** Change since the last measurement at least 28 days ago (null if none that old). */
  since4Weeks: number | null;
  /** The first value, and the one the 4-week change is measured from (to show changes in another unit). */
  startCm: number;
  fourWeeksAgoCm: number | null;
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
        startCm: points[0].cm,
        fourWeeksAgoCm: old && old !== latest ? old.cm : null,
        points,
      },
    ];
  });
}
