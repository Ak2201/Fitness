import { MUSCLES, type Muscle } from "@/lib/training/library";
import type { SetType } from "./records";
import { isPerformed, type TrackingType } from "./tracking";

/**
 * Muscle recovery estimate, worked out from logged sets only. It is a rough guide, not a measurement.
 *
 * - Only working sets count: warm-ups and empty sets (no reps) are left out.
 * - Cardio exercises and time-only exercises (duration, distance + time) add no load.
 * - Each working set adds 1 to the exercise's primary muscle and 0.5 to each secondary muscle.
 * - That load fades exponentially: it halves every HALF_LIFE_HOURS (36 h for large muscles, 24 h for small ones),
 *   so a hard session is mostly gone after ~2–3 days for small muscles and ~3–5 days for large ones.
 * - FULL_LOAD_SETS sets' worth of remaining load counts as 0% recovered; none counts as 100%.
 * - Status from percent recovered: fresh ≥ 90, recovering 50–89, worked < 50.
 * - Only the last RECOVERY_WINDOW_HOURS (7 days) are used; a set from that long ago has faded to under 4%.
 */

export type RecoveryStatus = "fresh" | "recovering" | "worked";

/** Muscles shown on the map (cardio is not a muscle group). */
export type MapMuscle = Exclude<Muscle, "cardio">;
export const MAP_MUSCLES: readonly MapMuscle[] = MUSCLES.filter((m): m is MapMuscle => m !== "cardio");

export const LARGE_HALF_LIFE_HOURS = 36;
export const SMALL_HALF_LIFE_HOURS = 24;

/** Hours for the remaining load on a muscle to halve. */
export const HALF_LIFE_HOURS: Record<MapMuscle, number> = {
  chest: LARGE_HALF_LIFE_HOURS,
  back: LARGE_HALF_LIFE_HOURS,
  lats: LARGE_HALF_LIFE_HOURS,
  quads: LARGE_HALF_LIFE_HOURS,
  hamstrings: LARGE_HALF_LIFE_HOURS,
  glutes: LARGE_HALF_LIFE_HOURS,
  lower_back: LARGE_HALF_LIFE_HOURS,
  shoulders: SMALL_HALF_LIFE_HOURS,
  rear_delts: SMALL_HALF_LIFE_HOURS,
  traps: SMALL_HALF_LIFE_HOURS,
  calves: SMALL_HALF_LIFE_HOURS,
  biceps: SMALL_HALF_LIFE_HOURS,
  triceps: SMALL_HALF_LIFE_HOURS,
  forearms: SMALL_HALF_LIFE_HOURS,
  abs: SMALL_HALF_LIFE_HOURS,
};

/** Remaining load (in working sets) that counts as fully worked: about one hard session for a muscle. */
export const FULL_LOAD_SETS = 8;
export const SECONDARY_LOAD = 0.5;
export const FRESH_AT = 90;
export const RECOVERING_AT = 50;
export const RECOVERY_WINDOW_HOURS = 7 * 24;

/** Exercise types that add no muscle load here (cardio and holds/timed work). */
const NO_LOAD_TYPES: ReadonlySet<TrackingType> = new Set(["duration", "distance_duration"]);

export interface RecoverySet {
  /** ISO time the set was done (the workout's start time is close enough). */
  performedAt: string;
  setType: SetType;
  primaryMuscle: Muscle;
  secondaryMuscles: readonly Muscle[];
  trackingType: TrackingType;
  reps: number | null;
  durationSeconds: number | null;
  distanceM: number | null;
}

export interface RecoveryMuscle {
  muscle: MapMuscle;
  status: RecoveryStatus;
  /** 0–100, whole number. */
  percentRecovered: number;
  /** Whole hours since a working set last loaded this muscle; null if not in the window. */
  hoursSince: number | null;
}

export interface RecoveryResult {
  /** Every map muscle, in body order. */
  muscles: RecoveryMuscle[];
  /** Fresh muscles, most recovered first, then body order. */
  ready: MapMuscle[];
  /** True when at least one working set counted. */
  hasData: boolean;
}

export function recoveryStatus(percent: number): RecoveryStatus {
  if (percent >= FRESH_AT) return "fresh";
  if (percent >= RECOVERING_AT) return "recovering";
  return "worked";
}

const isMapMuscle = (m: Muscle): m is MapMuscle => m !== "cardio";

/** Per-muscle recovery at `now` from the sets given. Same input and `now` always give the same result. */
export function muscleRecovery(sets: readonly RecoverySet[], now: string | Date): RecoveryResult {
  const nowMs = typeof now === "string" ? Date.parse(now) : now.getTime();
  const fatigue = new Map<MapMuscle, number>();
  const lastHours = new Map<MapMuscle, number>();
  let hasData = false;

  const add = (muscle: MapMuscle, load: number, hours: number) => {
    fatigue.set(muscle, (fatigue.get(muscle) ?? 0) + load * 0.5 ** (hours / HALF_LIFE_HOURS[muscle]));
    const prev = lastHours.get(muscle);
    if (prev === undefined || hours < prev) lastHours.set(muscle, hours);
  };

  for (const s of sets) {
    if (s.setType === "warmup" || s.primaryMuscle === "cardio" || NO_LOAD_TYPES.has(s.trackingType)) continue;
    if (!isPerformed(s.trackingType, s)) continue;
    const at = Date.parse(s.performedAt);
    if (!Number.isFinite(at)) continue;
    // A time slightly ahead of `now` (clock differences) counts as just done.
    const hours = Math.max(0, (nowMs - at) / 3_600_000);
    if (hours > RECOVERY_WINDOW_HOURS) continue;
    hasData = true;
    add(s.primaryMuscle, 1, hours);
    for (const m of new Set(s.secondaryMuscles)) if (isMapMuscle(m) && m !== s.primaryMuscle) add(m, SECONDARY_LOAD, hours);
  }

  const muscles: RecoveryMuscle[] = MAP_MUSCLES.map((muscle) => {
    const load = fatigue.get(muscle) ?? 0;
    const percentRecovered = Math.round(100 * (1 - Math.min(1, load / FULL_LOAD_SETS)));
    const h = lastHours.get(muscle);
    return { muscle, status: recoveryStatus(percentRecovered), percentRecovered, hoursSince: h === undefined ? null : Math.floor(h) };
  });
  const order = new Map(MAP_MUSCLES.map((m, i) => [m, i]));
  const ready = muscles
    .filter((m) => m.status === "fresh")
    .sort((a, b) => b.percentRecovered - a.percentRecovered || order.get(a.muscle)! - order.get(b.muscle)!)
    .map((m) => m.muscle);
  return { muscles, ready, hasData };
}

/** Friendly muscle names for the map and lists. */
export const MUSCLE_LABELS: Record<MapMuscle, string> = {
  chest: "Chest",
  back: "Upper back",
  lats: "Lats",
  shoulders: "Shoulders",
  rear_delts: "Rear shoulders",
  traps: "Traps",
  quads: "Quads",
  hamstrings: "Hamstrings",
  glutes: "Glutes",
  calves: "Calves",
  biceps: "Biceps",
  triceps: "Triceps",
  forearms: "Forearms",
  abs: "Abs",
  lower_back: "Lower back",
};

/** "just now", "5 h ago", "2 days ago". */
export function formatHoursAgo(hours: number | null): string {
  if (hours === null) return "not in the last 7 days";
  if (hours < 1) return "just now";
  if (hours < 48) return `${hours} h ago`;
  return `${Math.floor(hours / 24)} days ago`;
}
