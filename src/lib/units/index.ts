/**
 * Units for showing and typing workout numbers. Storage never changes: weights are kilograms (2 dp)
 * and distances metres (2 dp). Values are converted only at the edges (display and input).
 */

export const WEIGHT_UNITS = ["kg", "lb"] as const;
export const DISTANCE_UNITS = ["km", "mi"] as const;
export type WeightUnit = (typeof WEIGHT_UNITS)[number];
export type DistanceUnit = (typeof DISTANCE_UNITS)[number];

export interface Units {
  weight: WeightUnit;
  distance: DistanceUnit;
}
export const DEFAULT_UNITS: Units = { weight: "kg", distance: "km" };

/** Long distances (runs, rides) use km/mi; short ones (carries, sled pushes) use m/yd. */
export type DistanceScale = "long" | "short";

export const KG_PER_LB = 0.45359237;
export const M_PER_MI = 1609.344;
export const M_PER_YD = 0.9144;
/** lb inputs and displays snap to this grid (covers 2.5 lb and 1.25 lb plates). */
export const LB_STEP = 0.25;

const round = (n: number, dp: number) => {
  const f = 10 ** dp;
  return Math.round((n + Number.EPSILON * Math.sign(n)) * f) / f;
};
const snap = (n: number, step: number) => round(Math.round(n / step) * step, 4);

/** Raw conversion from kg (no rounding). */
export function kgToUnit(kg: number, unit: WeightUnit): number {
  return unit === "kg" ? kg : kg / KG_PER_LB;
}

/** A stored kg value as the number to show: kg to 2 dp, lb on the 0.25 lb grid (no drift on round trips). */
export function displayWeight(kg: number, unit: WeightUnit): number {
  return unit === "kg" ? round(kg, 2) : snap(kg / KG_PER_LB, LB_STEP);
}

/** A typed weight in the user's unit → kg to store (lb snaps to 0.25 lb first). */
export function weightInputToKg(value: number, unit: WeightUnit): number {
  return unit === "kg" ? round(value, 2) : round(snap(value, LB_STEP) * KG_PER_LB, 2);
}

/** A weight step typed in the user's unit (e.g. "5 lb") → kg to store. */
export function unitToKgIncrement(value: number, unit: WeightUnit): number {
  return unit === "kg" ? round(value, 2) : round(value * KG_PER_LB, 2);
}

/**
 * Body weight (weigh-ins, plan targets, trends): no plate grid. kg shows up to 2 dp as stored,
 * lb to 1 dp. Typed lb converts exactly, so 165 lb → 74.84 kg → 165 lb again.
 */
export function displayBodyWeight(kg: number, unit: WeightUnit): number {
  return unit === "kg" ? round(kg, 2) : round(kg / KG_PER_LB, 1);
}
export function bodyWeightInputToKg(value: number, unit: WeightUnit): number {
  return unit === "kg" ? round(value, 2) : round(value * KG_PER_LB, 2);
}
/** "79.4 kg", "175.1 lb". */
export function formatBodyWeight(kg: number, unit: WeightUnit): string {
  return `${formatNumber(displayBodyWeight(kg, unit))} ${unit}`;
}
/** A change or rate in kg (e.g. per week) in the user's unit, to `dp` decimals: "0.50", "1.10". */
export function bodyWeightDelta(kg: number, unit: WeightUnit, dp = 2): string {
  return kgToUnit(kg, unit).toFixed(dp);
}

/** "135", "62.5", "1.25": at most 2 decimals, no trailing zeros. */
export function formatNumber(n: number, maxDp = 2): string {
  return String(round(n, maxDp));
}

export const weightLabel = (unit: WeightUnit) => unit;

/** "135 lb", "+10 kg", "−20 kg" (assistance). */
export function formatWeight(kg: number, unit: WeightUnit, opts: { sign?: "+" | "-" } = {}): string {
  const prefix = opts.sign === "+" ? "+" : opts.sign === "-" ? "−" : "";
  return `${prefix}${formatNumber(displayWeight(kg, unit))} ${unit}`;
}

/** Total volume as a whole number: "12,345 kg". */
export function formatVolume(kg: number, unit: WeightUnit): string {
  return `${Math.round(kgToUnit(kg, unit)).toLocaleString("en-US")} ${unit}`;
}

const metresPer = (unit: DistanceUnit, scale: DistanceScale) =>
  scale === "long" ? (unit === "km" ? 1000 : M_PER_MI) : unit === "km" ? 1 : M_PER_YD;

export function distanceLabel(unit: DistanceUnit, scale: DistanceScale = "long"): string {
  return scale === "long" ? unit : unit === "km" ? "m" : "yd";
}

/** A typed distance in the user's unit → metres to store (2 dp). */
export function distanceInputToM(value: number, unit: DistanceUnit, scale: DistanceScale = "long"): number {
  return round(value * metresPer(unit, scale), 2);
}

/** Stored metres → the number to show (2 dp for km/mi, 1 dp for m/yd). */
export function displayDistance(m: number, unit: DistanceUnit, scale: DistanceScale = "long"): number {
  return round(m / metresPer(unit, scale), scale === "long" ? 2 : 1);
}

export function formatDistance(m: number, unit: DistanceUnit, scale: DistanceScale = "long"): string {
  return `${formatNumber(displayDistance(m, unit, scale))} ${distanceLabel(unit, scale)}`;
}

/** "1:30", "0:05", "1:02:03". */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

/** "1:30" → 90, "1:02:03" → 3723, "90" → 90 seconds. Null when it isn't a time. */
export function parseDuration(text: string): number | null {
  const t = text.trim();
  if (!/^\d+(:\d{1,2}){0,2}$/.test(t)) return null;
  const parts = t.split(":").map(Number);
  if (parts.slice(1).some((p) => p > 59)) return null;
  return parts.reduce((total, p) => total * 60 + p, 0);
}

/** Seconds per km or mile, as "5:00 /km". */
export function formatPace(distanceM: number, seconds: number, unit: DistanceUnit): string {
  if (!(distanceM > 0) || !(seconds > 0)) return "–";
  return `${formatDuration((seconds / distanceM) * metresPer(unit, "long"))} /${unit}`;
}

/** Seconds per km (lower is faster), or null when it can't be worked out. */
export function paceSecondsPerKm(distanceM: number, seconds: number): number | null {
  return distanceM > 0 && seconds > 0 ? round((seconds / distanceM) * 1000, 1) : null;
}

/** A profiles row (or nothing) → the units to use; anything unexpected falls back to kg and km. */
export function parseUnits(row: { weight_unit?: string | null; distance_unit?: string | null } | null | undefined): Units {
  return { weight: row?.weight_unit === "lb" ? "lb" : "kg", distance: row?.distance_unit === "mi" ? "mi" : "km" };
}
