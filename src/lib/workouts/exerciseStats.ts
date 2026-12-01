import type { PastSession } from "@/lib/training/overload";
import { paceSecondsPerKm } from "@/lib/units";
import { estimate1RM } from "./e1rm";
import { countsVolume, setVolumeKg, type SetValues, type TrackingType } from "./tracking";

/** What a chart value measures, so it can be shown in the user's units. */
export type MetricKind = "weight" | "reps" | "duration" | "distance" | "pace";
export type MetricKey =
  | "e1rm"
  | "heaviestKg"
  | "volumeKg"
  | "bestSetVolumeKg"
  | "mostReps"
  | "totalReps"
  | "leastAssistKg"
  | "longestSeconds"
  | "totalSeconds"
  | "distanceM"
  | "paceSecPerKm";

export interface MetricInfo {
  key: MetricKey;
  label: string;
  long: string;
  kind: MetricKind;
  /** Pace and assistance: lower is better. */
  lowerIsBetter?: boolean;
}

export const METRICS: Record<MetricKey, MetricInfo> = {
  e1rm: { key: "e1rm", label: "Est. 1RM", long: "Estimated one-rep max", kind: "weight" },
  heaviestKg: { key: "heaviestKg", label: "Heaviest", long: "Heaviest weight", kind: "weight" },
  volumeKg: { key: "volumeKg", label: "Volume", long: "Session volume", kind: "weight" },
  bestSetVolumeKg: { key: "bestSetVolumeKg", label: "Best set", long: "Best set volume", kind: "weight" },
  mostReps: { key: "mostReps", label: "Most reps", long: "Most reps in a set", kind: "reps" },
  totalReps: { key: "totalReps", label: "Total reps", long: "Total reps", kind: "reps" },
  leastAssistKg: { key: "leastAssistKg", label: "Assistance", long: "Least assistance", kind: "weight", lowerIsBetter: true },
  longestSeconds: { key: "longestSeconds", label: "Longest", long: "Longest set", kind: "duration" },
  totalSeconds: { key: "totalSeconds", label: "Total time", long: "Total time", kind: "duration" },
  distanceM: { key: "distanceM", label: "Distance", long: "Total distance", kind: "distance" },
  paceSecPerKm: { key: "paceSecPerKm", label: "Pace", long: "Best pace", kind: "pace", lowerIsBetter: true },
};

/** Which charts make sense for each tracking type (first = shown first). */
export const CHART_METRICS: Record<TrackingType, MetricKey[]> = {
  weight_reps: ["heaviestKg", "e1rm", "bestSetVolumeKg", "volumeKg", "totalReps"],
  bodyweight_reps: ["mostReps", "totalReps"],
  weighted_bodyweight: ["heaviestKg", "mostReps", "bestSetVolumeKg", "volumeKg", "totalReps"],
  assisted_bodyweight: ["leastAssistKg", "mostReps"],
  duration: ["longestSeconds", "totalSeconds"],
  distance_duration: ["distanceM", "totalSeconds", "paceSecPerKm"],
  weight_distance: ["heaviestKg", "distanceM"],
};

export interface ExercisePoint {
  date: string;
  values: Record<MetricKey, number | null>;
  /** The session's best set (by the type's main measure), shown as text in the user's units. */
  best: SetValues | null;
}

const maxOf = (xs: number[]) => (xs.length ? Math.max(...xs) : null);
const minOf = (xs: number[]) => (xs.length ? Math.min(...xs) : null);
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** One point per session (oldest first) for the exercise detail charts. Sessions are working sets only. */
export function exercisePoints(sessionsNewestFirst: readonly PastSession[], type: TrackingType = "weight_reps"): ExercisePoint[] {
  return [...sessionsNewestFirst].reverse().map((s) => {
    const sets = s.sets.map((x) => ({ weightKg: x.weightKg, reps: x.reps, durationSeconds: x.durationSeconds ?? null, distanceM: x.distanceM ?? null }));
    const reps = sets.map((x) => x.reps).filter((r) => r > 0);
    const durations = sets.map((x) => x.durationSeconds ?? 0).filter((d) => d > 0);
    const distances = sets.map((x) => x.distanceM ?? 0).filter((d) => d > 0);
    const weights = sets.filter((x) => x.reps > 0 || (x.distanceM ?? 0) > 0).map((x) => x.weightKg);
    const e1rms = type === "weight_reps" ? sets.map((x) => estimate1RM(x.weightKg, x.reps)).filter((x): x is number => x !== null) : [];
    const totalDist = sum(distances);
    const totalTime = sum(sets.filter((x) => (x.distanceM ?? 0) > 0).map((x) => x.durationSeconds ?? 0));

    const values: Record<MetricKey, number | null> = {
      e1rm: maxOf(e1rms),
      heaviestKg: weights.length ? Math.max(0, ...weights) : null,
      volumeKg: Math.round(sum(sets.map((x) => setVolumeKg(type, x)))),
      bestSetVolumeKg: countsVolume(type) ? maxOf(sets.map((x) => setVolumeKg(type, x)).filter((v) => v > 0)) : null,
      mostReps: maxOf(reps),
      totalReps: reps.length ? sum(reps) : null,
      leastAssistKg: type === "assisted_bodyweight" ? minOf(sets.filter((x) => x.reps > 0).map((x) => x.weightKg)) : null,
      longestSeconds: maxOf(durations),
      totalSeconds: durations.length ? sum(durations) : null,
      distanceM: distances.length ? Math.round(totalDist * 100) / 100 : null,
      paceSecPerKm: paceSecondsPerKm(totalDist, totalTime),
    };

    // Best set: by e1RM (falling back to weight) for lifts, else by the main measure.
    const score = (x: (typeof sets)[number]) => {
      switch (type) {
        case "weight_reps":
          return estimate1RM(x.weightKg, x.reps) ?? x.weightKg;
        case "weighted_bodyweight":
          return x.weightKg * 1000 + x.reps;
        case "assisted_bodyweight":
          return -x.weightKg * 1000 + x.reps;
        case "bodyweight_reps":
          return x.reps;
        case "duration":
          return x.durationSeconds ?? 0;
        case "distance_duration":
          return x.distanceM ?? 0;
        case "weight_distance":
          return x.weightKg * 100000 + (x.distanceM ?? 0);
      }
    };
    const best = sets.length ? sets.reduce((a, b) => (score(b) > score(a) ? b : a)) : null;
    return { date: s.date, values, best };
  });
}
