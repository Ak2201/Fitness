import type { PastSession } from "@/lib/training/overload";
import { paceSecondsPerKm } from "@/lib/units";
import { estimate1RM, MAX_REPS_FOR_E1RM } from "./e1rm";
import type { SetType } from "./records";
import { countsVolume, isPerformed, setVolumeKg, TRACKING_FIELDS, type SetValues, type TrackingType } from "./tracking";

/** Tabs on the exercise page. */
export const EXERCISE_TABS = ["summary", "history", "records", "howto"] as const;
export type ExerciseTab = (typeof EXERCISE_TABS)[number];

/** One logged set of the exercise, warm-ups included. */
export interface DetailSet extends SetValues {
  setNumber: number;
  setType: SetType;
}

/** One finished workout's sets for the exercise. */
export interface DetailSession {
  workoutId: string;
  workoutName: string;
  date: string;
  startedAt: string;
  sets: DetailSet[];
}

/** A record and where it was set. */
export interface RecordEntry {
  value: number;
  date: string;
  workoutId: string;
  /** The set that holds the record (null for whole-session records). */
  set: SetValues | null;
}

export interface RepRecord {
  reps: number;
  weightKg: number;
  /** The set that proves it (it may have more reps than `reps`). */
  set: SetValues;
  date: string;
  workoutId: string;
}

export interface ExerciseRecords {
  heaviestKg: RecordEntry | null;
  bestE1RM: RecordEntry | null;
  bestSetVolumeKg: RecordEntry | null;
  bestSessionVolumeKg: RecordEntry | null;
  mostReps: RecordEntry | null;
  bestSessionReps: RecordEntry | null;
  leastAssistKg: RecordEntry | null;
  longestSeconds: RecordEntry | null;
  bestSessionSeconds: RecordEntry | null;
  longestDistanceM: RecordEntry | null;
  bestSessionDistanceM: RecordEntry | null;
  bestPaceSecPerKm: RecordEntry | null;
  /** Load types only: the heaviest weight lifted for at least 1, 2, … 12 reps. */
  repRecords: RepRecord[];
}

export const REP_RECORD_MAX = MAX_REPS_FOR_E1RM;

const values = (s: DetailSet): SetValues => ({ weightKg: s.weightKg, reps: s.reps, durationSeconds: s.durationSeconds, distanceM: s.distanceM });
const working = (s: DetailSet, type: TrackingType) => s.setType !== "warmup" && isPerformed(type, s);

/** Sessions oldest first, so ties keep the first time a record was reached. */
const oldestFirst = (sessions: readonly DetailSession[]) => [...sessions].sort((a, b) => a.startedAt.localeCompare(b.startedAt));

/**
 * All-time records for one exercise from its finished sessions (warm-ups never count). Only the
 * records that fit the tracking type are filled in; a later set must beat a record (not tie it).
 */
export function exerciseRecords(sessions: readonly DetailSession[], type: TrackingType): ExerciseRecords {
  const f = TRACKING_FIELDS[type];
  const out: ExerciseRecords = {
    heaviestKg: null,
    bestE1RM: null,
    bestSetVolumeKg: null,
    bestSessionVolumeKg: null,
    mostReps: null,
    bestSessionReps: null,
    leastAssistKg: null,
    longestSeconds: null,
    bestSessionSeconds: null,
    longestDistanceM: null,
    bestSessionDistanceM: null,
    bestPaceSecPerKm: null,
    repRecords: [],
  };
  const rep = new Map<number, RepRecord>();

  const offer = (key: Exclude<keyof ExerciseRecords, "repRecords">, value: number | null, s: DetailSession, set: SetValues | null, lowerIsBetter = false) => {
    if (value === null || !Number.isFinite(value)) return;
    const cur = out[key];
    if (cur === null || (lowerIsBetter ? value < cur.value : value > cur.value)) out[key] = { value, date: s.date, workoutId: s.workoutId, set };
  };

  for (const s of oldestFirst(sessions)) {
    const sets = s.sets.filter((x) => working(x, type));
    if (sets.length === 0) continue;
    for (const x of sets) {
      const v = values(x);
      const w = x.weightKg ?? 0;
      const r = x.reps ?? 0;
      if (f.weight === "load" || f.weight === "added") offer("heaviestKg", w > 0 ? w : null, s, v);
      if (type === "weight_reps") offer("bestE1RM", estimate1RM(w, r), s, v);
      if (countsVolume(type)) offer("bestSetVolumeKg", w * r > 0 ? w * r : null, s, v);
      if (f.reps && type !== "weight_reps") offer("mostReps", r > 0 ? r : null, s, v);
      if (type === "assisted_bodyweight") offer("leastAssistKg", Math.max(0, w), s, v, true);
      if (f.duration) offer("longestSeconds", (x.durationSeconds ?? 0) > 0 ? x.durationSeconds : null, s, v);
      if (f.distance) offer("longestDistanceM", (x.distanceM ?? 0) > 0 ? x.distanceM : null, s, v);
      if (type === "distance_duration") offer("bestPaceSecPerKm", paceSecondsPerKm(x.distanceM ?? 0, x.durationSeconds ?? 0), s, v, true);
      if (countsVolume(type) && w > 0) {
        for (let n = 1; n <= Math.min(r, REP_RECORD_MAX); n++) {
          const cur = rep.get(n);
          if (!cur || w > cur.weightKg) rep.set(n, { reps: n, weightKg: w, set: v, date: s.date, workoutId: s.workoutId });
        }
      }
    }
    const sum = (pick: (x: DetailSet) => number) => sets.reduce((t, x) => t + pick(x), 0);
    if (countsVolume(type)) offer("bestSessionVolumeKg", Math.round(sum((x) => setVolumeKg(type, x))) || null, s, null);
    if (f.reps && type !== "weight_reps") offer("bestSessionReps", sum((x) => x.reps ?? 0) || null, s, null);
    if (type === "duration" || type === "distance_duration") offer("bestSessionSeconds", sum((x) => x.durationSeconds ?? 0) || null, s, null);
    if (f.distance) offer("bestSessionDistanceM", Math.round(sum((x) => x.distanceM ?? 0) * 100) / 100 || null, s, null);
  }
  out.repRecords = [...rep.values()].sort((a, b) => a.reps - b.reps);
  return out;
}

/** True when a record's date (ISO) falls in `year` ("2026"). */
export function recordSetInYear(date: string, year: string): boolean {
  return date.startsWith(`${year}-`);
}

/** How many all-time records (and rep records) were set in `year`, for the "This year" markers. */
export function recordsSetInYear(r: ExerciseRecords, year: string): { records: number; repRecords: number } {
  let records = 0;
  for (const [key, entry] of Object.entries(r)) if (key !== "repRecords" && entry && recordSetInYear((entry as RecordEntry).date, year)) records++;
  return { records, repRecords: r.repRecords.filter((x) => recordSetInYear(x.date, year)).length };
}

/** Newest-first working sets per session, in the shape the charts and progression use. */
export function toPastSessions(sessions: readonly DetailSession[], type: TrackingType): PastSession[] {
  return [...sessions]
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
    .map((s) => ({
      date: s.date,
      isDeload: false,
      sets: s.sets
        .filter((x) => working(x, type))
        .sort((a, b) => a.setNumber - b.setNumber)
        .map((x) => ({ weightKg: x.weightKg ?? 0, reps: x.reps ?? 0, rpe: null, targetReps: null, durationSeconds: x.durationSeconds, distanceM: x.distanceM })),
    }))
    .filter((s) => s.sets.length > 0);
}

/** Estimated 1RM of one set, for the history list (weight × reps only). */
export function setE1RM(type: TrackingType, s: SetValues): number | null {
  return type === "weight_reps" ? estimate1RM(s.weightKg ?? 0, s.reps ?? 0) : null;
}
