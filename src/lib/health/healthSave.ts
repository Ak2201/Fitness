import { estimateActivityKcal, STRENGTH_SESSION_MET } from "@/lib/activity/met";

/**
 * Saving workouts logged on the phone to Apple Health through the "FitPlan Sync" Shortcut.
 *
 * The Shortcut asks /api/shortcuts/health/pending for finished web workouts not yet saved, runs Health's
 * "Log Workout" action for each, then tells /api/shortcuts/health/saved which ones it saved.
 *
 * Counting twice is avoided on the way back:
 * - the FitPlan Sync posts Health workouts to the app again; a strength workout that starts within 3 minutes of a
 *   gym session already in the app is skipped (shortcut_health_sync). So the type is ALWAYS strength here: a
 *   cardio type would not match that rule and would come back as a second activity.
 * - the full Health export import skips the watch app's own workouts by source, and (since Phase 16) also skips
 *   strength workouts at a gym session's time, whichever app wrote them (`dropGymOverlaps`).
 */

/** Health's name for the activity type, as the Shortcut's "Log Workout" action lists it. */
export const HEALTH_WORKOUT_TYPE = "Traditional Strength Training";
/** Same default as shortcut_health_sync uses when there is no weigh-in yet. */
export const DEFAULT_WEIGHT_KG = 70;
/** A strength workout this close to a gym session's start is that gym session. */
export const GYM_OVERLAP_MS = 3 * 60_000;
const MAX_MINUTES = 24 * 60;

export interface PendingWorkout {
  id: string;
  name?: string | null;
  startedAt: string;
  finishedAt: string;
  /** The user's latest weigh-in in the app (same on every row), null when there is none. */
  weightKg?: number | null;
}

const MIN_KG = 25;
const MAX_KG = 350;
const plausibleKg = (kg: number | null | undefined): kg is number => typeof kg === "number" && Number.isFinite(kg) && kg >= MIN_KG && kg <= MAX_KG;

/**
 * The body weight for the energy estimate: the latest weigh-in in the app first (what the rest of the app uses), then the
 * weight the Shortcut read from Health, else null (toHealthWorkouts then uses the 70 kg default). Impossible values are skipped.
 */
export function pickWeightKg(appKg: number | null | undefined, healthKg: number | null | undefined): number | null {
  if (plausibleKg(appKg)) return appKg;
  if (plausibleKg(healthKg)) return healthKg;
  return null;
}

export interface HealthWorkout {
  id: string;
  type: typeof HEALTH_WORKOUT_TYPE;
  /** ISO 8601 in UTC, whole seconds. */
  start: string;
  end: string;
  minutes: number;
  /** Active energy (above resting), estimated as general resistance training: never a measurement. */
  kcal: number;
  kcalEstimated: true;
}

const isoSeconds = (ms: number) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");

/**
 * Shapes pending workouts for "Log Workout". Energy uses the same maths as gym sessions in the daily balance
 * ((MET − 1) × kg × hours with the resistance-training MET). Rows with unreadable or impossible times are left out.
 */
export function toHealthWorkouts(pending: readonly PendingWorkout[], weightKg: number | null): HealthWorkout[] {
  const kg = weightKg !== null && Number.isFinite(weightKg) && weightKg > 0 ? weightKg : DEFAULT_WEIGHT_KG;
  const out: HealthWorkout[] = [];
  for (const p of pending) {
    const start = Date.parse(p.startedAt);
    const end = Date.parse(p.finishedAt);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) continue;
    const exact = (end - start) / 60_000;
    if (exact > MAX_MINUTES) continue;
    const minutes = Math.max(1, Math.round(exact * 10) / 10);
    out.push({
      id: p.id,
      type: HEALTH_WORKOUT_TYPE,
      start: isoSeconds(start),
      end: isoSeconds(Math.max(end, start + 60_000)),
      minutes,
      kcal: estimateActivityKcal(STRENGTH_SESSION_MET, kg, minutes),
      kcalEstimated: true,
    });
  }
  return out;
}

/** True when `startedAt` is within 3 minutes of any gym session's start. */
export function overlapsGymSession(startedAt: string, gymStarts: readonly string[]): boolean {
  const t = Date.parse(startedAt);
  if (!Number.isFinite(t)) return false;
  return gymStarts.some((g) => {
    const s = Date.parse(g);
    return Number.isFinite(s) && Math.abs(s - t) <= GYM_OVERLAP_MS;
  });
}

/** Leaves out strength workouts that are a gym session already in the app (saved to Health by the watch or the Shortcut). */
export function dropGymOverlaps<W extends { type: string; startedAt: string }>(workouts: readonly W[], gymStarts: readonly string[]): W[] {
  return workouts.filter((w) => !(w.type === "strength" && overlapsGymSession(w.startedAt, gymStarts)));
}

/** The started_at range to look up gym sessions for a batch's strength workouts (±3 min), or null if it has none. */
export function gymLookupWindow(workouts: readonly { type: string; startedAt: string }[]): { from: string; to: string } | null {
  const times = workouts.filter((w) => w.type === "strength").map((w) => Date.parse(w.startedAt)).filter(Number.isFinite);
  if (times.length === 0) return null;
  return { from: new Date(Math.min(...times) - GYM_OVERLAP_MS).toISOString(), to: new Date(Math.max(...times) + GYM_OVERLAP_MS).toISOString() };
}
