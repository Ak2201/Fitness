import { paceSecondsPerKm } from "@/lib/units";
import { estimate1RM } from "./e1rm";
import { isPerformed, type TrackingType } from "./tracking";

export type SetType = "warmup" | "normal" | "drop" | "failure";
export type RecordKind = "weight" | "e1rm" | "volume" | "reps" | "duration" | "distance" | "pace" | "assist";

/** All-time bests for one exercise. Only the ones that fit its tracking type are filled in. */
export interface ExerciseBests {
  heaviestKg: number | null;
  bestE1RM: number | null;
  /** Best single set: weight × reps. */
  bestSetVolume: number | null;
  mostReps: number | null;
  longestSeconds: number | null;
  longestDistanceM: number | null;
  /** Seconds per km; lower is faster. */
  bestPaceSecPerKm: number | null;
  /** Assisted exercises: the least help used (lower is better; 0 = unassisted). */
  leastAssistKg: number | null;
}

export interface RecordSet {
  weightKg: number | null;
  reps: number | null;
  durationSeconds?: number | null;
  distanceM?: number | null;
  setType: SetType;
}

export const EMPTY_BESTS: ExerciseBests = {
  heaviestKg: null,
  bestE1RM: null,
  bestSetVolume: null,
  mostReps: null,
  longestSeconds: null,
  longestDistanceM: null,
  bestPaceSecPerKm: null,
  leastAssistKg: null,
};

const max = (a: number | null, b: number | null) => (a === null ? b : b === null ? a : Math.max(a, b));
const min = (a: number | null, b: number | null) => (a === null ? b : b === null ? a : Math.min(a, b));
const pos = (n: number | null | undefined) => (n !== null && n !== undefined && n > 0 ? n : null);

/** What one set is worth for each record that applies to this tracking type. */
function setValues(s: RecordSet, type: TrackingType): ExerciseBests {
  const w = s.weightKg ?? 0;
  const r = s.reps ?? 0;
  const b = { ...EMPTY_BESTS };
  switch (type) {
    case "weight_reps":
      b.heaviestKg = pos(w);
      b.bestE1RM = estimate1RM(w, r);
      b.bestSetVolume = pos(w * r);
      break;
    case "weighted_bodyweight":
      b.heaviestKg = pos(w);
      b.bestSetVolume = pos(w * r);
      b.mostReps = pos(r);
      break;
    case "assisted_bodyweight":
      b.leastAssistKg = r > 0 ? Math.max(0, w) : null;
      b.mostReps = pos(r);
      break;
    case "bodyweight_reps":
      b.mostReps = pos(r);
      break;
    case "duration":
      b.longestSeconds = pos(s.durationSeconds);
      break;
    case "distance_duration":
      b.longestDistanceM = pos(s.distanceM);
      b.longestSeconds = pos(s.durationSeconds);
      b.bestPaceSecPerKm = paceSecondsPerKm(s.distanceM ?? 0, s.durationSeconds ?? 0);
      break;
    case "weight_distance":
      b.heaviestKg = pos(w);
      b.longestDistanceM = pos(s.distanceM);
      break;
  }
  return b;
}

const counts = (s: RecordSet, type: TrackingType) => s.setType !== "warmup" && isPerformed(type, s);

function merge(a: ExerciseBests, b: ExerciseBests): ExerciseBests {
  return {
    heaviestKg: max(a.heaviestKg, b.heaviestKg),
    bestE1RM: max(a.bestE1RM, b.bestE1RM),
    bestSetVolume: max(a.bestSetVolume, b.bestSetVolume),
    mostReps: max(a.mostReps, b.mostReps),
    longestSeconds: max(a.longestSeconds, b.longestSeconds),
    longestDistanceM: max(a.longestDistanceM, b.longestDistanceM),
    bestPaceSecPerKm: min(a.bestPaceSecPerKm, b.bestPaceSecPerKm),
    leastAssistKg: min(a.leastAssistKg, b.leastAssistKg),
  };
}

export function bestsFrom(sets: readonly RecordSet[], type: TrackingType = "weight_reps"): ExerciseBests {
  let b = { ...EMPTY_BESTS };
  for (const s of sets) if (counts(s, type)) b = merge(b, setValues(s, type));
  return b;
}

const isEmpty = (b: ExerciseBests) => Object.values(b).every((v) => v === null);

/** Higher is better for every record except pace and assistance. */
const CHECKS: { kind: RecordKind; key: keyof ExerciseBests; lowerIsBetter?: boolean }[] = [
  { kind: "weight", key: "heaviestKg" },
  { kind: "e1rm", key: "bestE1RM" },
  { kind: "volume", key: "bestSetVolume" },
  { kind: "reps", key: "mostReps" },
  { kind: "duration", key: "longestSeconds" },
  { kind: "distance", key: "longestDistanceM" },
  { kind: "pace", key: "bestPaceSecPerKm", lowerIsBetter: true },
  { kind: "assist", key: "leastAssistKg", lowerIsBetter: true },
];

/**
 * Which records each set (in logged order) beats: compared with earlier workouts and with earlier sets
 * in this workout. Nothing counts as a record the very first time an exercise is done.
 */
export function markRecords(sets: readonly RecordSet[], previous: ExerciseBests | undefined, type: TrackingType = "weight_reps"): RecordKind[][] {
  if (!previous || isEmpty(previous)) return sets.map(() => []);
  let best = { ...previous };
  return sets.map((s) => {
    if (!counts(s, type)) return [];
    const mine = setValues(s, type);
    const kinds: RecordKind[] = [];
    for (const c of CHECKS) {
      const was = best[c.key];
      const now = mine[c.key];
      if (was === null || now === null) continue;
      if (c.lowerIsBetter ? now < was : now > was) kinds.push(c.kind);
    }
    best = merge(best, mine);
    return kinds;
  });
}

export const RECORD_LABELS: Record<RecordKind, string> = {
  weight: "Heaviest weight",
  e1rm: "Best estimated 1RM",
  volume: "Best set volume",
  reps: "Most reps",
  duration: "Longest time",
  distance: "Longest distance",
  pace: "Best pace",
  assist: "Least assistance",
};
