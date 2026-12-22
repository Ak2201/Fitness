import { estimate1RM } from "@/lib/workouts/e1rm";
import { paceSecondsPerKm } from "@/lib/units";
import type { SetType } from "@/lib/workouts/records";
import type { TrackingType } from "@/lib/workouts/tracking";
import { EXERCISES, EXERCISES_BY_SLUG, type Exercise } from "./library";

/**
 * Plateau hint (Phase 16, extended in Phase 17). An exercise is on a plateau when its best hasn't been beaten for 4+
 * sessions spanning 3+ weeks. "Best" follows the tracking type, the same way the Records tab does:
 *   weight × reps / weighted: estimated 1RM; bodyweight: most reps; assisted: least assistance (lower is better, and
 *   0 kg means done without help, so no plateau); time: longest hold; distance & time: longest distance OR best pace
 *   (either improving is progress); weight & distance: heaviest load carried.
 * Then the logger quietly suggests a tip (worded for the type) and 2–3 alternatives with the same main muscle and
 * movement pattern. Everything is computed from logged rows.
 */

export const PLATEAU_MIN_SESSIONS = 4;
export const PLATEAU_MIN_DAYS = 21;
/** Recent sessions averaging under this share of the best count as a dip (suggest a lighter week). */
const DIP_RATIO = 0.95;
/** Climbing back after a dip (latest stalled session this much above the first) is progress, not a plateau. */
const RECOVERING_RATIO = 1.05;
const MAX_ALTERNATIVES = 3;

export interface PlateauSet {
  setType: SetType;
  weightKg: number | null;
  reps: number | null;
  durationSeconds?: number | null;
  distanceM?: number | null;
}

export interface PlateauSession {
  /** performed_on (YYYY-MM-DD). */
  date: string;
  isDeload?: boolean;
  sets: readonly PlateauSet[];
}

export interface Plateau {
  /** The best of the main measure, in its own unit (kg, reps, seconds, metres; for assisted the least kg of help). */
  best: number;
  /** Sessions since the best that didn't beat it. */
  stalledSessions: number;
  /** Whole weeks those sessions span. */
  weeks: number;
  /** Their main-measure values, oldest first (sessions without one are left out). */
  stalledScores: number[];
  /** How close each stalled session came to the best (1 = matched it), on its closest measure. Oldest first. */
  stalledRatios: number[];
  /** Reps of their working sets. */
  stalledReps: number[];
}

export type PlateauTipKind = "deload" | "rep_range" | "back_off";
export interface PlateauHint {
  slug: string;
  stalledSessions: number;
  weeks: number;
  tip: { kind: PlateauTipKind; text: string };
  alternatives: { slug: string; name: string }[];
}

const working = (s: PlateauSet) => s.setType !== "warmup";

const pos = (n: number | null | undefined): number | null => (n !== null && n !== undefined && Number.isFinite(n) && n > 0 ? n : null);
const better = (a: number, b: number, lower: boolean) => (lower ? a < b : a > b);
const keepBest = (cur: number | null, v: number | null, lower: boolean) => (v === null ? cur : cur === null || better(v, cur, lower) ? v : cur);

/** The measures a plateau is judged on for each tracking type: the first is the main one. */
interface Measure {
  lowerIsBetter: boolean;
  /** One working set's value, or null when the set doesn't count for this measure. */
  value: (s: PlateauSet) => number | null;
  /**
   * Judged only at the best level of another measure (its index): e.g. more reps at the same assistance, or farther
   * with the same load. Counts as progress only while that level matches the best so far, and starts over whenever
   * the other measure sets a new best.
   */
  atBestOf?: number;
}
const MEASURES: Record<TrackingType, readonly Measure[]> = {
  weight_reps: [{ lowerIsBetter: false, value: (s) => estimate1RM(s.weightKg ?? 0, s.reps ?? 0) }],
  weighted_bodyweight: [{ lowerIsBetter: false, value: (s) => estimate1RM(s.weightKg ?? 0, s.reps ?? 0) }],
  bodyweight_reps: [{ lowerIsBetter: false, value: (s) => pos(s.reps) }],
  // Weight is the assistance here; a set counts once reps were done (no weight = no help), as in records.ts.
  assisted_bodyweight: [
    { lowerIsBetter: true, value: (s) => ((s.reps ?? 0) > 0 ? Math.max(0, s.weightKg ?? 0) : null) },
    // More reps at the same assistance is progress too (the planner adds reps before taking help away).
    { lowerIsBetter: false, value: (s) => pos(s.reps), atBestOf: 0 },
  ],
  duration: [{ lowerIsBetter: false, value: (s) => pos(s.durationSeconds) }],
  distance_duration: [
    { lowerIsBetter: false, value: (s) => pos(s.distanceM) },
    { lowerIsBetter: true, value: (s) => paceSecondsPerKm(s.distanceM ?? 0, s.durationSeconds ?? 0) },
  ],
  weight_distance: [
    { lowerIsBetter: false, value: (s) => (pos(s.distanceM) !== null ? pos(s.weightKg) : null) },
    // Carrying the heaviest load farther is progress too.
    { lowerIsBetter: false, value: (s) => pos(s.distanceM), atBestOf: 0 },
  ],
};

/** One session's best on each measure (null where nothing counts). Warm-ups are left out. */
export function sessionMeasures(type: TrackingType, sets: readonly PlateauSet[]): (number | null)[] {
  const measures = MEASURES[type];
  const bestOf = (m: Measure, include: (s: PlateauSet) => boolean) => {
    let best: number | null = null;
    for (const s of sets) if (working(s) && include(s)) best = keepBest(best, m.value(s), m.lowerIsBetter);
    return best;
  };
  const plain = measures.map((m) => (m.atBestOf === undefined ? bestOf(m, () => true) : null));
  return measures.map((m, k) => {
    if (m.atBestOf === undefined) return plain[k];
    const level = plain[m.atBestOf];
    const parent = measures[m.atBestOf];
    return level === null ? null : bestOf(m, (s) => parent.value(s) === level);
  });
}

/** One session's main score, or null when nothing counts. */
export function sessionScore(type: TrackingType, sets: readonly PlateauSet[]): number | null {
  return sessionMeasures(type, sets)[0];
}

/** How close `v` came to `best` (1 = matched or beat it), whichever way is better. */
function closeness(v: number, best: number, lower: boolean): number {
  if (lower) return v <= best ? 1 : best / v;
  return best <= 0 || v >= best ? 1 : v / best;
}

const dayNumber = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / 86_400_000);

/** A stored set row with its workout, as the plateau query reads it. */
export interface PlateauRow {
  workoutId: string;
  slug: string;
  date: string;
  isDeload: boolean;
  setType: string;
  weightKg: number | string | null;
  reps: number | null;
  durationSeconds?: number | null;
  distanceM?: number | string | null;
}

const SET_TYPES: readonly SetType[] = ["warmup", "normal", "drop", "failure"];

/** Rows (any order) → sessions per exercise, one per workout. */
export function groupPlateauRows(rows: readonly PlateauRow[]): Map<string, PlateauSession[]> {
  const bySlug = new Map<string, Map<string, { date: string; isDeload: boolean; sets: PlateauSet[] }>>();
  for (const r of rows) {
    const sessions = bySlug.get(r.slug) ?? new Map<string, { date: string; isDeload: boolean; sets: PlateauSet[] }>();
    const s = sessions.get(r.workoutId) ?? { date: r.date, isDeload: r.isDeload, sets: [] };
    s.sets.push({
      setType: SET_TYPES.includes(r.setType as SetType) ? (r.setType as SetType) : "normal",
      weightKg: r.weightKg === null ? null : Number(r.weightKg),
      reps: r.reps,
      ...(r.durationSeconds !== undefined ? { durationSeconds: r.durationSeconds === null ? null : Number(r.durationSeconds) } : {}),
      ...(r.distanceM !== undefined ? { distanceM: r.distanceM === null ? null : Number(r.distanceM) } : {}),
    });
    sessions.set(r.workoutId, s);
    bySlug.set(r.slug, sessions);
  }
  return new Map([...bySlug].map(([slug, m]) => [slug, [...m.values()]]));
}

/** The plateau, or null when the exercise is still improving or there isn't enough history. Any order in, deloads left out. */
export function detectPlateau(sessions: readonly PlateauSession[], type: TrackingType): Plateau | null {
  const measures = MEASURES[type];
  const scored = sessions
    .filter((s) => !s.isDeload)
    .map((s) => ({ s, m: sessionMeasures(type, s.sets) }))
    .filter((x) => x.m.some((v) => v !== null))
    .sort((a, b) => a.s.date.localeCompare(b.s.date));
  if (scored.length < PLATEAU_MIN_SESSIONS + 1) return null;

  // The last session that beat everything before it on any measure.
  const running: (number | null)[] = measures.map(() => null);
  let bestIndex = 0;
  scored.forEach((x, i) => {
    const newBest = measures.map(() => false);
    measures.forEach((m, k) => {
      const v = x.m[k];
      if (v === null || m.atBestOf !== undefined) return;
      if (running[k] === null || better(v, running[k] as number, m.lowerIsBetter)) {
        running[k] = v;
        newBest[k] = true;
      }
    });
    measures.forEach((m, k) => {
      const v = x.m[k];
      if (v === null || m.atBestOf === undefined) return;
      const p = m.atBestOf;
      if (newBest[p])
        running[k] = v; // a new level: start over from this session
      else if (x.m[p] !== null && x.m[p] === running[p] && (running[k] === null || better(v, running[k] as number, m.lowerIsBetter))) {
        running[k] = v;
        newBest[k] = true;
      }
    });
    if (newBest.some(Boolean)) bestIndex = i;
  });
  const best = running;
  const main = best[0];
  if (main === null) return null;
  // Done without any help: time to move on to the full bodyweight version, not a plateau.
  if (type === "assisted_bodyweight" && main <= 0) return null;

  const stalled = scored.slice(bestIndex + 1);
  if (stalled.length < PLATEAU_MIN_SESSIONS) return null;
  const span = dayNumber(stalled[stalled.length - 1].s.date) - dayNumber(stalled[0].s.date);
  if (span < PLATEAU_MIN_DAYS) return null;
  // Climbing back after a dip, on any measure, is progress.
  const first = stalled[0].m;
  const last = stalled[stalled.length - 1].m;
  const recovering = measures.some((m, k) => {
    const a = first[k];
    const b = last[k];
    if (a === null || b === null || a <= 0 || b <= 0) return false;
    if (m.atBestOf !== undefined && first[m.atBestOf] !== last[m.atBestOf]) return false;
    return (m.lowerIsBetter ? a / b : b / a) >= RECOVERING_RATIO;
  });
  if (recovering) return null;
  return {
    best: main,
    stalledSessions: stalled.length,
    weeks: Math.floor(span / 7),
    stalledScores: stalled.map((x) => x.m[0]).filter((v): v is number => v !== null),
    stalledRatios: stalled.map((x) =>
      Math.max(
        ...x.m.map((v, k) => {
          const p = measures[k].atBestOf;
          if (v === null || best[k] === null || (p !== undefined && x.m[p] !== best[p])) return 0;
          return closeness(v, best[k] as number, measures[k].lowerIsBetter);
        }),
      ),
    ),
    stalledReps: stalled.flatMap((x) => x.s.sets.filter((s) => working(s) && s.reps !== null && s.reps > 0).map((s) => s.reps as number)),
  };
}

type TipFamily = "load" | "assisted" | "time" | "cardio" | "carry";
const FAMILY: Record<TrackingType, TipFamily> = {
  weight_reps: "load",
  weighted_bodyweight: "load",
  bodyweight_reps: "load",
  assisted_bodyweight: "assisted",
  duration: "time",
  distance_duration: "cardio",
  weight_distance: "carry",
};

/** Our own wording, per kind of exercise. Families without reps never get the rep-range tip. */
const TIPS: Record<TipFamily, Partial<Record<PlateauTipKind, string>> & { deload: string; back_off: string }> = {
  load: {
    deload: "Your recent sessions are below your best. Take a lighter week (about 10% less weight, same sets), then build back up.",
    rep_range: "You've been doing the same reps for a while. Try a different rep range for 3–4 weeks: heavier sets of 4–6 or lighter sets of 10–12.",
    back_off: "Add a back-off set: after your main sets, take off about 10% and do one more set with good form, stopping a rep or two short of failure.",
  },
  assisted: {
    deload:
      "Your recent sessions needed more assistance than your best. Take an easier week with a little more help, same sets, then work the assistance back down.",
    rep_range:
      "You've been doing the same reps for a while. For 3–4 weeks, try fewer reps (4–6) with one step less assistance, then go back to your usual range.",
    back_off: "Try your first set with one step less assistance, even for fewer reps, then finish with your usual sets.",
  },
  time: {
    deload: "Your recent holds are shorter than your best. Take an easier week (holds about 10% shorter, same sets), then build back up.",
    back_off: "Add 5 seconds to your first hold each session, or switch to a slightly harder version with shorter holds for a few weeks.",
  },
  cardio: {
    deload: "Your recent sessions are below your best. Take an easier week at a relaxed pace, then build back up.",
    back_off: "Mix it up for a few weeks: one session of short, faster intervals and one longer, easy session usually moves both pace and distance.",
  },
  carry: {
    deload: "Your recent loads are below your best. Take a lighter week (about 10% less load, same distance), then build back up.",
    back_off: "For a few weeks, carry a heavier load over a shorter distance, then go back to your usual distance.",
  },
};

/** One plain tip for the plateau, decided in code and worded for the exercise's tracking type. */
export function plateauTip(p: Plateau, type: TrackingType = "weight_reps"): { kind: PlateauTipKind; text: string } {
  const tips = TIPS[FAMILY[type]];
  const avg = p.stalledRatios.length > 0 ? p.stalledRatios.reduce((a, b) => a + b, 0) / p.stalledRatios.length : 1;
  let kind: PlateauTipKind;
  if (avg < DIP_RATIO) kind = "deload";
  else if (tips.rep_range && p.stalledReps.length > 0 && Math.max(...p.stalledReps) - Math.min(...p.stalledReps) <= 2) kind = "rep_range";
  else kind = "back_off";
  return { kind, text: tips[kind] ?? tips.back_off };
}

/** Library exercises with the same main muscle and pattern, not avoided and not excluded (e.g. already in the workout). */
export function plateauAlternatives(
  slug: string,
  avoid: readonly string[],
  exclude: readonly string[],
  library: readonly Exercise[] = EXERCISES,
): { slug: string; name: string }[] {
  const ex = EXERCISES_BY_SLUG.get(slug);
  if (!ex) return [];
  const skip = new Set([slug, ...avoid, ...exclude]);
  const same = library.filter((e) => e.pattern === ex.pattern && e.primaryMuscle === ex.primaryMuscle && !skip.has(e.slug));
  // Different equipment first, so the swap actually changes the stimulus.
  const ordered = [...same.filter((e) => e.equipment !== ex.equipment), ...same.filter((e) => e.equipment === ex.equipment)];
  return ordered.slice(0, MAX_ALTERNATIVES).map((e) => ({ slug: e.slug, name: e.name }));
}

/** Everything the logger shows for one exercise, or null when it isn't on a plateau. */
export function plateauHint(input: {
  slug: string;
  trackingType: TrackingType;
  sessions: readonly PlateauSession[];
  avoid: readonly string[];
  exclude: readonly string[];
}): PlateauHint | null {
  const p = detectPlateau(input.sessions, input.trackingType);
  if (!p) return null;
  return {
    slug: input.slug,
    stalledSessions: p.stalledSessions,
    weeks: p.weeks,
    tip: plateauTip(p, input.trackingType),
    alternatives: plateauAlternatives(input.slug, input.avoid, input.exclude),
  };
}
