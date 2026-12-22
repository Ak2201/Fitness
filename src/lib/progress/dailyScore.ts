import { isoWeekdayOf } from "@/lib/training/queue";

/**
 * A 0–100 score for one day, built only from the parts that have data. Parts without data are left out
 * and the rest are scaled up so their points still add to 100. The day may still be going, so eating
 * and drinking count as progress towards the goal; only going well over calories tapers the points.
 */

export const DEFAULT_STEP_GOAL = 8000;

export type ScorePartId = "calories" | "protein" | "training" | "water" | "steps";

/** Share of the score for each part when every part has data (adds to 100). */
export const SCORE_WEIGHTS: Record<ScorePartId, number> = { calories: 30, protein: 25, training: 20, water: 15, steps: 10 };
const ORDER: ScorePartId[] = ["calories", "protein", "training", "water", "steps"];

/** Full points within ±10% of the calorie target; zero points at 35% over. */
export const CALORIE_BAND = 0.1;
export const CALORIE_OVER_ZERO = 0.35;

export interface DailyScoreInput {
  /** Null when no food is logged for the day or there's no plan. */
  calories: { eaten: number; target: number } | null;
  protein: { eatenG: number; targetG: number } | null;
  /** Null when the user's gym days aren't known. */
  training: { gymDay: boolean; workoutsDone: number } | null;
  /** Null when no water is logged for the day. */
  water: { ml: number; goalMl: number } | null;
  /** Null when no step count arrived for the day. */
  steps: { steps: number; goal: number } | null;
}

export interface ScorePart {
  id: ScorePartId;
  label: string;
  detail: string;
  points: number;
  maxPoints: number;
}

export interface DailyScore {
  /** Null when no part has data yet. */
  score: number | null;
  headline: string;
  parts: ScorePart[];
}

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);
const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

/** 0–1 points for calories eaten against the day's target. */
export function calorieFraction(eaten: number, target: number): number {
  if (!(target > 0)) return 0;
  const ratio = Math.max(0, eaten) / target;
  const low = 1 - CALORIE_BAND;
  const high = 1 + CALORIE_BAND;
  if (ratio < low) return clamp01(ratio / low);
  if (ratio <= high) return 1;
  return clamp01(1 - (ratio - high) / (1 + CALORIE_OVER_ZERO - high));
}

/** Whether a date falls on one of the chosen gym days (ISO weekdays, Monday = 1). */
export function isGymDay(date: string, gymDays: readonly number[]): boolean {
  return gymDays.includes(isoWeekdayOf(date));
}

interface RawPart {
  id: ScorePartId;
  label: string;
  detail: string;
  fraction: number;
}

function caloriesPart(c: { eaten: number; target: number }): RawPart {
  const diff = Math.round(c.eaten - c.target);
  const ratio = c.eaten / c.target;
  let detail: string;
  if (Math.abs(ratio - 1) <= CALORIE_BAND) detail = `${fmt(c.eaten)} of ${fmt(c.target)} kcal. Right on target.`;
  else if (diff < 0) detail = `${fmt(c.eaten)} of ${fmt(c.target)} kcal so far. ${fmt(-diff)} kcal to go.`;
  else detail = `${fmt(diff)} kcal over today. Tomorrow is a fresh start.`;
  return { id: "calories", label: "Calories in range", detail, fraction: calorieFraction(c.eaten, c.target) };
}

function proteinPart(p: { eatenG: number; targetG: number }): RawPart {
  const left = Math.round(p.targetG - p.eatenG);
  return {
    id: "protein",
    label: "Protein",
    detail: left <= 0 ? `${fmt(p.eatenG)} g. Goal reached.` : `${fmt(p.eatenG)} of ${fmt(p.targetG)} g. ${fmt(left)} g to go.`,
    fraction: clamp01(p.eatenG / p.targetG),
  };
}

function trainingPart(t: { gymDay: boolean; workoutsDone: number }): RawPart {
  if (t.gymDay) {
    return t.workoutsDone > 0
      ? { id: "training", label: "Workout", detail: "Workout done. Nice work.", fraction: 1 }
      : { id: "training", label: "Workout", detail: "Gym day. There's still time for a session.", fraction: 0 };
  }
  return t.workoutsDone > 0
    ? { id: "training", label: "Rest day", detail: "You fitted in an extra session.", fraction: 1 }
    : { id: "training", label: "Rest day", detail: "Resting helps your muscles recover.", fraction: 1 };
}

function waterPart(w: { ml: number; goalMl: number }): RawPart {
  const done = w.ml >= w.goalMl;
  return {
    id: "water",
    label: "Water",
    detail: done ? `${fmt(w.ml)} ml. Goal reached.` : `${fmt(w.ml)} of ${fmt(w.goalMl)} ml.`,
    fraction: clamp01(w.ml / w.goalMl),
  };
}

function stepsPart(s: { steps: number; goal: number }): RawPart {
  const done = s.steps >= s.goal;
  return {
    id: "steps",
    label: "Steps",
    detail: done ? `${fmt(s.steps)} steps. Goal reached.` : `${fmt(s.steps)} of ${fmt(s.goal)} steps.`,
    fraction: clamp01(s.steps / s.goal),
  };
}

/** Splits 100 between the given weights so the whole numbers add to exactly 100 (largest remainder). */
function scaleTo100(weights: readonly number[]): number[] {
  const total = weights.reduce((a, b) => a + b, 0);
  const exact = weights.map((w) => (w / total) * 100);
  const out = exact.map(Math.floor);
  let left = 100 - out.reduce((a, b) => a + b, 0);
  const byRemainder = exact.map((e, i) => ({ i, r: e - Math.floor(e) })).sort((a, b) => b.r - a.r || a.i - b.i);
  for (const { i } of byRemainder) {
    if (left <= 0) break;
    out[i]++;
    left--;
  }
  return out;
}

function headlineFor(score: number | null): string {
  if (score === null) return "Log food, water or a workout to see your score.";
  if (score >= 80) return "Great day so far!";
  if (score >= 50) return "Good progress today.";
  return "Every small step counts. You've got this.";
}

export function dailyScore(input: DailyScoreInput): DailyScore {
  const raw: RawPart[] = [];
  for (const id of ORDER) {
    if (id === "calories" && input.calories && input.calories.target > 0) raw.push(caloriesPart(input.calories));
    if (id === "protein" && input.protein && input.protein.targetG > 0) raw.push(proteinPart(input.protein));
    if (id === "training" && input.training) raw.push(trainingPart(input.training));
    if (id === "water" && input.water && input.water.goalMl > 0) raw.push(waterPart(input.water));
    if (id === "steps" && input.steps && input.steps.goal > 0) raw.push(stepsPart(input.steps));
  }
  // A rest day with nothing else logged isn't a score yet: show the empty state, not 100 for doing nothing.
  const onlyQuietRest = raw.length === 1 && raw[0].id === "training" && input.training && !input.training.gymDay && input.training.workoutsDone === 0;
  if (raw.length === 0 || onlyQuietRest) return { score: null, headline: headlineFor(null), parts: [] };

  const max = scaleTo100(raw.map((p) => SCORE_WEIGHTS[p.id]));
  const parts = raw.map((p, i) => ({ id: p.id, label: p.label, detail: p.detail, maxPoints: max[i], points: Math.round(p.fraction * max[i]) }));
  const score = parts.reduce((t, p) => t + p.points, 0);
  return { score, headline: headlineFor(score), parts };
}
