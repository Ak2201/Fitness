import { estimate1RM } from "@/lib/workouts/e1rm";
import type { SetType } from "@/lib/workouts/records";
import type { TrackingType } from "@/lib/workouts/tracking";
import { EXERCISES, EXERCISES_BY_SLUG, type Exercise } from "./library";

/**
 * Plateau hint (Phase 16). An exercise is on a plateau when its best estimated 1RM (weight × reps) or its most reps
 * (bodyweight) hasn't beaten the best so far for 4+ sessions spanning 3+ weeks. Then the logger quietly suggests a
 * tip and 2–3 alternatives with the same main muscle and movement pattern. Everything is computed from logged rows.
 */

export const PLATEAU_MIN_SESSIONS = 4;
export const PLATEAU_MIN_DAYS = 21;
/** Recent sessions averaging under this share of the best count as a dip (suggest a lighter week). */
const DIP_RATIO = 0.95;
const MAX_ALTERNATIVES = 3;

export interface PlateauSet {
  setType: SetType;
  weightKg: number | null;
  reps: number | null;
}

export interface PlateauSession {
  /** performed_on (YYYY-MM-DD). */
  date: string;
  isDeload?: boolean;
  sets: readonly PlateauSet[];
}

export interface Plateau {
  best: number;
  /** Sessions since the best that didn't beat it. */
  stalledSessions: number;
  /** Whole weeks those sessions span. */
  weeks: number;
  /** Their scores, oldest first. */
  stalledScores: number[];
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

/** One session's score, or null when the type isn't tracked for plateaus (time, distance, assisted) or nothing counts. */
export function sessionScore(type: TrackingType, sets: readonly PlateauSet[]): number | null {
  let best: number | null = null;
  for (const s of sets) {
    if (!working(s)) continue;
    let v: number | null = null;
    if (type === "weight_reps" || type === "weighted_bodyweight") v = estimate1RM(s.weightKg ?? 0, s.reps ?? 0);
    else if (type === "bodyweight_reps") v = s.reps !== null && s.reps > 0 ? s.reps : null;
    if (v !== null && (best === null || v > best)) best = v;
  }
  return best;
}

const dayNumber = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / 86_400_000);

/** The plateau, or null when the exercise is still improving or there isn't enough history. Any order in, deloads left out. */
export function detectPlateau(sessions: readonly PlateauSession[], type: TrackingType): Plateau | null {
  const scored = sessions
    .filter((s) => !s.isDeload)
    .map((s) => ({ s, score: sessionScore(type, s.sets) }))
    .filter((x): x is { s: PlateauSession; score: number } => x.score !== null)
    .sort((a, b) => a.s.date.localeCompare(b.s.date));
  if (scored.length < PLATEAU_MIN_SESSIONS + 1) return null;

  // The last session that beat everything before it.
  let bestIndex = 0;
  for (let i = 1; i < scored.length; i++) if (scored[i].score > scored[bestIndex].score) bestIndex = i;
  const stalled = scored.slice(bestIndex + 1);
  if (stalled.length < PLATEAU_MIN_SESSIONS) return null;
  const span = dayNumber(stalled[stalled.length - 1].s.date) - dayNumber(stalled[0].s.date);
  if (span < PLATEAU_MIN_DAYS) return null;
  return {
    best: scored[bestIndex].score,
    stalledSessions: stalled.length,
    weeks: Math.floor(span / 7),
    stalledScores: stalled.map((x) => x.score),
    stalledReps: stalled.flatMap((x) => x.s.sets.filter((s) => working(s) && s.reps !== null && s.reps > 0).map((s) => s.reps as number)),
  };
}

const TIPS: Record<PlateauTipKind, string> = {
  deload: "Your recent sessions are below your best. Take a lighter week (about 10% less weight, same sets), then build back up.",
  rep_range: "You've been doing the same reps for a while. Try a different rep range for 3–4 weeks: heavier sets of 4–6 or lighter sets of 10–12.",
  back_off: "Add a back-off set: after your main sets, take off about 10% and do one more set with good form, stopping a rep or two short of failure.",
};

/** One plain tip for the plateau, decided in code. */
export function plateauTip(p: Plateau): { kind: PlateauTipKind; text: string } {
  const avg = p.stalledScores.reduce((a, b) => a + b, 0) / p.stalledScores.length;
  let kind: PlateauTipKind;
  if (avg < p.best * DIP_RATIO) kind = "deload";
  else if (p.stalledReps.length > 0 && Math.max(...p.stalledReps) - Math.min(...p.stalledReps) <= 2) kind = "rep_range";
  else kind = "back_off";
  return { kind, text: TIPS[kind] };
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
    tip: plateauTip(p),
    alternatives: plateauAlternatives(input.slug, input.avoid, input.exclude),
  };
}
