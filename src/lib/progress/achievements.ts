import { addDays } from "@/lib/nutrition";
import { dateInZone } from "@/lib/time/zone";
import { weekStreak } from "@/lib/workouts/calendar";
import { isWorkingSet, recordsPerWorkout, weekStart, type ExerciseLookup, type StatsSet, type StatsWorkout } from "@/lib/workouts/stats";
import { setVolumeKg } from "@/lib/workouts/tracking";

/**
 * Badges worked out from history every time (never stored), like personal records. Once a badge's rule
 * has been met on some day it stays earned, even if a streak later breaks. Locked badges show progress.
 *
 * Rules:
 * - Workout counts and volume are dated at the workout that crossed the line (workouts in start order).
 * - Volume is weight × reps of working sets (warm-ups and non-load exercises don't count), stored in kg.
 * - Food streak: days in a row with any food logged. Locked progress = the current streak (ending
 *   today, or yesterday when today isn't logged yet).
 * - Training streak: weeks (Mon–Sun) in a row with a finished workout; dated at the first workout of the
 *   week that completed the run. Locked progress = `weekStreak()`.
 * - Fast: finished and at least as long as its goal; dated by its end in the user's time zone.
 * - Water: days in total (not necessarily in a row) reaching the CURRENT water goal.
 * - Weight halfway: lose/gain plans only; first weigh-in on or after the plan began that is at least half
 *   way from the plan's start weight to its target.
 */

export type AchievementIcon = "dumbbell" | "trophy" | "medal" | "utensils" | "calendar" | "weight" | "timer" | "droplet" | "camera" | "target";
export type ProgressUnit = "count" | "days" | "weeks" | "kg" | "bodyKg";

export interface Achievement {
  id: string;
  title: string;
  description: string;
  icon: AchievementIcon;
  /** The user's local date the badge was earned, or null while locked. */
  earnedOn: string | null;
  /** Progress while locked (null once earned). `kg` = lifted volume, `bodyKg` = body weight change. */
  progress: { current: number; target: number; unit: ProgressUnit } | null;
}

export interface AchievementInput {
  today: string;
  timeZone: string | undefined;
  /** Finished workouts with their sets. */
  workouts: readonly StatsWorkout[];
  sets: readonly StatsSet[];
  lookup: ExerciseLookup;
  /** Dates with any food logged (duplicates fine). */
  foodDates: readonly string[];
  /** One entry per water log row. */
  water: readonly { date: string; ml: number }[];
  waterGoalMl: number;
  fasts: readonly { startedAt: string; endedAt: string | null; goalHours: number }[];
  photoDates: readonly string[];
  weight: {
    goal: string;
    startKg: number;
    targetKg: number | null;
    /** Date the plan began; earlier weigh-ins don't count. */
    planStart: string;
    weighIns: readonly { date: string; weightKg: number }[];
  } | null;
}

const WORKOUT_MILESTONES = [10, 50, 100] as const;
const VOLUME_MILESTONES = [
  { id: "volume-100k", kg: 100_000, title: "Heavy lifter" },
  { id: "volume-1m", kg: 1_000_000, title: "Iron mountain" },
] as const;

const uniqSorted = (dates: readonly string[]) => [...new Set(dates)].sort();
const round1 = (n: number) => Math.round(n * 10) / 10;

function badge(base: Omit<Achievement, "earnedOn" | "progress">, earnedOn: string | null, progress: Achievement["progress"]): Achievement {
  return { ...base, earnedOn, progress: earnedOn ? null : progress };
}

/** Date on which a run of `length` consecutive calendar days was first reached, or null. */
export function longestRunReached(dates: readonly string[], length: number): string | null {
  const days = uniqSorted(dates);
  let run = 0;
  let prev: string | null = null;
  for (const d of days) {
    run = prev !== null && addDays(prev, 1) === d ? run + 1 : 1;
    if (run >= length) return d;
    prev = d;
  }
  return null;
}

/** Days in a row with an entry, ending today (or yesterday when today has none yet). */
function currentDayStreak(today: string, dates: readonly string[]): number {
  const set = new Set(dates);
  let day = set.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (set.has(day) && n < 5000) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

/** First workout date of the week that completed a run of `length` consecutive training weeks. */
function weekRunReached(workoutDates: readonly string[], length: number): string | null {
  const firstInWeek = new Map<string, string>();
  for (const d of uniqSorted(workoutDates)) {
    const w = weekStart(d);
    if (!firstInWeek.has(w)) firstInWeek.set(w, d);
  }
  let run = 0;
  let prev: string | null = null;
  for (const [w, first] of [...firstInWeek].sort((a, b) => a[0].localeCompare(b[0]))) {
    run = prev !== null && addDays(prev, 7) === w ? run + 1 : 1;
    if (run >= length) return first;
    prev = w;
  }
  return null;
}

function workoutBadges(input: AchievementInput): Achievement[] {
  const ordered = [...input.workouts].sort((a, b) => a.startedAt.localeCompare(b.startedAt) || a.id.localeCompare(b.id));
  const count = ordered.length;
  const out: Achievement[] = [
    badge(
      { id: "first-workout", title: "First workout", description: "Finish your first workout.", icon: "dumbbell" },
      ordered[0]?.date ?? null,
      { current: Math.min(count, 1), target: 1, unit: "count" },
    ),
  ];
  for (const n of WORKOUT_MILESTONES) {
    out.push(
      badge(
        { id: `workouts-${n}`, title: `${n} workouts`, description: `Finish ${n} workouts.`, icon: n >= 100 ? "trophy" : "medal" },
        ordered[n - 1]?.date ?? null,
        { current: Math.min(count, n), target: n, unit: "count" },
      ),
    );
  }

  const records = recordsPerWorkout(ordered, input.sets, input.lookup);
  const firstPr = ordered.find((w) => (records.get(w.id) ?? 0) > 0);
  out.push(
    badge(
      { id: "first-pr", title: "First personal record", description: "Beat one of your own bests.", icon: "trophy" },
      firstPr?.date ?? null,
      { current: 0, target: 1, unit: "count" },
    ),
  );

  const volumeByWorkout = new Map<string, number>();
  for (const s of input.sets) {
    const type = input.lookup(s.exerciseSlug)?.trackingType ?? "weight_reps";
    if (!isWorkingSet(s, type)) continue;
    volumeByWorkout.set(s.workoutId, (volumeByWorkout.get(s.workoutId) ?? 0) + setVolumeKg(type, s));
  }
  let total = 0;
  const crossed = new Map<string, string>();
  for (const w of ordered) {
    total += volumeByWorkout.get(w.id) ?? 0;
    for (const m of VOLUME_MILESTONES) if (!crossed.has(m.id) && total >= m.kg) crossed.set(m.id, w.date);
  }
  for (const m of VOLUME_MILESTONES) {
    out.push(
      badge(
        { id: m.id, title: m.title, description: "Lift this much in total across all your workouts.", icon: "weight" },
        crossed.get(m.id) ?? null,
        { current: Math.round(Math.min(total, m.kg)), target: m.kg, unit: "kg" },
      ),
    );
  }

  const dates = ordered.map((w) => w.date);
  out.push(
    badge(
      { id: "training-4w", title: "Four-week habit", description: "Train at least once a week, four weeks in a row.", icon: "calendar" },
      weekRunReached(dates, 4),
      { current: Math.min(weekStreak(input.today, dates), 4), target: 4, unit: "weeks" },
    ),
  );
  return out;
}

function foodBadges(input: AchievementInput): Achievement[] {
  const current = currentDayStreak(input.today, input.foodDates);
  return [7, 30].map((n) =>
    badge(
      { id: `food-${n}`, title: n === 7 ? "Week of logging" : "Month of logging", description: `Log food ${n} days in a row.`, icon: "utensils" },
      longestRunReached(input.foodDates, n),
      { current: Math.min(current, n), target: n, unit: "days" },
    ),
  );
}

function fastBadge(input: AchievementInput): Achievement {
  const done = input.fasts
    .filter((f) => f.endedAt !== null && Date.parse(f.endedAt) - Date.parse(f.startedAt) >= f.goalHours * 3_600_000)
    .map((f) => f.endedAt!)
    .sort();
  return badge(
    { id: "first-fast", title: "First fast", description: "Finish a fast that reaches its goal.", icon: "timer" },
    done[0] ? dateInZone(new Date(done[0]), input.timeZone) : null,
    { current: 0, target: 1, unit: "count" },
  );
}

function waterBadge(input: AchievementInput): Achievement {
  const byDay = new Map<string, number>();
  for (const w of input.water) byDay.set(w.date, (byDay.get(w.date) ?? 0) + Math.max(0, w.ml));
  const hit = [...byDay].filter(([, ml]) => input.waterGoalMl > 0 && ml >= input.waterGoalMl).map(([d]) => d).sort();
  return badge(
    { id: "water-7", title: "Well watered", description: "Reach your water goal on 7 days.", icon: "droplet" },
    hit[6] ?? null,
    { current: Math.min(hit.length, 7), target: 7, unit: "days" },
  );
}

function photoBadge(input: AchievementInput): Achievement {
  const first = uniqSorted(input.photoDates)[0] ?? null;
  return badge(
    { id: "first-photo", title: "First progress photo", description: "Add a progress photo to see how far you've come.", icon: "camera" },
    first,
    { current: 0, target: 1, unit: "count" },
  );
}

function weightBadge(input: AchievementInput): Achievement | null {
  const w = input.weight;
  if (!w || (w.goal !== "lose" && w.goal !== "gain") || w.targetKg === null) return null;
  const distance = w.targetKg - w.startKg; // negative when losing
  if (Math.abs(distance) < 0.1) return null;
  const dir = Math.sign(distance);
  const half = Math.abs(distance) / 2;
  const moved = (kg: number) => (kg - w.startKg) * dir; // positive = toward the target
  const since = [...w.weighIns].filter((x) => x.date >= w.planStart).sort((a, b) => a.date.localeCompare(b.date));
  const reached = since.find((x) => moved(x.weightKg) >= half - 1e-9);
  const latest = since.at(-1);
  return badge(
    { id: "weight-halfway", title: "Halfway there", description: "Get halfway from your starting weight to your goal weight.", icon: "target" },
    reached?.date ?? null,
    { current: round1(Math.min(half, Math.max(0, latest ? moved(latest.weightKg) : 0))), target: round1(half), unit: "bodyKg" },
  );
}

/**
 * When the current weight goal began: plan versions made by schedule changes or calorie adjustments keep
 * the same start and target weight, so walk back from the newest version while those stay the same.
 * Returns the created_at of the earliest version in that run, or null without plans.
 */
export function goalStartedAt(versions: readonly { version: number; createdAt: string; startKg: number; targetKg: number | null }[]): string | null {
  const sorted = [...versions].sort((a, b) => b.version - a.version);
  const latest = sorted[0];
  if (!latest) return null;
  let start = latest;
  for (const v of sorted.slice(1)) {
    if (v.startKg !== latest.startKg || v.targetKg !== latest.targetKg) break;
    start = v;
  }
  return start.createdAt;
}

/** Every badge in display order. */
export function achievements(input: AchievementInput): Achievement[] {
  const weight = weightBadge(input);
  return [...workoutBadges(input), ...foodBadges(input), fastBadge(input), waterBadge(input), photoBadge(input), ...(weight ? [weight] : [])];
}
