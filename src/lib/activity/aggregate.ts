import { appleWorkoutName, mapAppleWorkoutType } from "./appleTypes";
import type { HealthRecord, HealthWorkout } from "./healthXml";
import type { ActivityType } from "./met";

/** The Apple Health source name of workouts saved by the FitPlan watch app (its display name). */
export const WATCH_APP_SOURCE = "FitPlan";

export const ACTIVE_ENERGY = "HKQuantityTypeIdentifierActiveEnergyBurned";
export const BODY_MASS = "HKQuantityTypeIdentifierBodyMass";
export const WANTED_RECORD_TYPES: ReadonlySet<string> = new Set([ACTIVE_ENERGY, BODY_MASS]);

export function toKcal(value: number, unit: string): number | null {
  const u = unit.trim().toLowerCase();
  if (u === "kcal" || u === "cal") return value; // Apple's "Cal" is the food Calorie (kcal)
  if (u === "kj") return value / 4.184;
  return null;
}

export function toKg(value: number, unit: string): number | null {
  const u = unit.trim().toLowerCase();
  if (u === "kg") return value;
  if (u === "lb" || u === "lbs") return value * 0.45359237;
  if (u === "g") return value / 1000;
  if (u === "st") return value * 6.35029318;
  return null;
}

function toMinutes(value: number, unit: string): number | null {
  const u = unit.trim().toLowerCase();
  if (u === "min") return value;
  if (u === "s" || u === "sec") return value / 60;
  if (u === "hr" || u === "h") return value * 60;
  return null;
}

const APPLE_DATE = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}) ([+-])(\d{2})(\d{2})$/;

/** Apple writes local time with an offset ("2026-11-30 07:12:45 +0530"), so the date part is the local day. */
export function localDate(appleDate: string): string | null {
  const m = APPLE_DATE.exec(appleDate.trim());
  return m ? m[1] : null;
}

export function toIso(appleDate: string): string | null {
  const m = APPLE_DATE.exec(appleDate.trim());
  if (!m) return null;
  const d = new Date(`${m[1]}T${m[2]}${m[3]}${m[4]}:${m[5]}`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Small stable hash (two FNV-1a passes) for de-duplicating workouts across re-imports. */
export function stableId(s: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193 ^ s.length;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x5bd1e995) >>> 0;
  }
  return `ah-${h1.toString(16).padStart(8, "0")}${h2.toString(16).padStart(8, "0")}`;
}

export interface ImportedWorkout {
  externalId: string;
  performedOn: string;
  startedAt: string;
  type: ActivityType;
  name: string;
  durationMin: number;
  calories: number | null;
}

export interface ImportSummary {
  dailyEnergy: { date: string; activeKcal: number }[];
  workouts: ImportedWorkout[];
  weighIns: { date: string; weightKg: number }[];
  range: { from: string; to: string } | null;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Collects what we keep from an export, within [minDate, maxDate]:
 * - active energy per day, using the single source with the highest total that day
 *   (iPhone and Watch often both record; adding them would double-count),
 * - workouts (duration, calories, mapped type),
 * - one body weight per day (the last reading that day).
 */
export class HealthAggregator {
  private energy = new Map<string, Map<string, number>>(); // date → source → kcal
  private weights = new Map<string, { at: string; kg: number }>();
  private workouts = new Map<string, ImportedWorkout>();

  constructor(private readonly minDate: string, private readonly maxDate: string) {}

  private inRange(date: string | null): date is string {
    return date !== null && date >= this.minDate && date <= this.maxDate;
  }

  addRecord(r: HealthRecord): void {
    const date = localDate(r.startDate);
    if (!this.inRange(date)) return;
    if (r.type === ACTIVE_ENERGY) {
      const kcal = toKcal(r.value, r.unit);
      if (kcal === null || kcal < 0) return;
      const bySource = this.energy.get(date) ?? new Map<string, number>();
      bySource.set(r.sourceName, (bySource.get(r.sourceName) ?? 0) + kcal);
      this.energy.set(date, bySource);
    } else if (r.type === BODY_MASS) {
      const kg = toKg(r.value, r.unit);
      if (kg === null || kg < 25 || kg > 350) return;
      const prev = this.weights.get(date);
      if (!prev || r.startDate >= prev.at) this.weights.set(date, { at: r.startDate, kg });
    }
  }

  addWorkout(w: HealthWorkout): void {
    // Saved by our own watch app: that gym session is already in the app with every set.
    if (w.sourceName === WATCH_APP_SOURCE) return;
    const date = localDate(w.startDate);
    const startedAt = toIso(w.startDate);
    if (!this.inRange(date) || !startedAt) return;

    let minutes = w.duration !== null ? toMinutes(w.duration, w.durationUnit) : null;
    if (minutes === null) {
      const end = toIso(w.endDate);
      minutes = end ? (Date.parse(end) - Date.parse(startedAt)) / 60000 : null;
    }
    if (minutes === null || minutes <= 0 || minutes > 1440) return;

    const kcal = w.energy ? toKcal(w.energy.value, w.energy.unit) : null;
    const externalId = stableId(`${w.startDate}|${w.activityType}|${w.sourceName}`);
    this.workouts.set(externalId, {
      externalId,
      performedOn: date,
      startedAt,
      type: mapAppleWorkoutType(w.activityType),
      name: appleWorkoutName(w.activityType),
      durationMin: round1(minutes),
      calories: kcal === null || kcal < 0 || kcal > 5000 ? null : Math.round(kcal),
    });
  }

  summary(): ImportSummary {
    const dailyEnergy = [...this.energy]
      .map(([date, bySource]) => ({ date, activeKcal: Math.round(Math.max(...bySource.values())) }))
      .filter((d) => d.activeKcal <= 10000)
      .sort((a, b) => a.date.localeCompare(b.date));
    const weighIns = [...this.weights]
      .map(([date, w]) => ({ date, weightKg: round1(w.kg) }))
      .sort((a, b) => a.date.localeCompare(b.date));
    const workouts = [...this.workouts.values()].sort((a, b) => a.startedAt.localeCompare(b.startedAt));

    const dates = [...dailyEnergy.map((d) => d.date), ...weighIns.map((w) => w.date), ...workouts.map((w) => w.performedOn)].sort();
    return { dailyEnergy, workouts, weighIns, range: dates.length ? { from: dates[0], to: dates[dates.length - 1] } : null };
  }
}
