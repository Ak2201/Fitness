import { addDays } from "@/lib/nutrition";
import { monthGrid } from "./calendar";
import type { Muscle } from "@/lib/training/library";
import { isoWeekdayOf } from "@/lib/training/queue";
import { markRecords, type RecordSet, bestsFrom, type SetType } from "./records";
import { isPerformed, setVolumeKg, type TrackingType } from "./tracking";

/**
 * Workout statistics: muscle split, weekly series and the monthly report. Everything is worked out
 * here from finished workouts and their sets, so the pages only fetch rows and draw.
 *
 * Counting rules (shown on the statistics page):
 * - Only working sets count: warm-ups and empty placeholder sets (0 reps / no time) are left out.
 * - A set counts 1 for the exercise's primary muscle and 0.5 for each secondary muscle.
 * - Cardio exercises are left out of the muscle split (they still count as workouts, sets and time).
 */

export interface StatsWorkout {
  id: string;
  /** performed_on (the user's local date). */
  date: string;
  /** ISO timestamp; orders workouts on the same day. */
  startedAt: string;
  durationSeconds: number | null;
}

export interface StatsSet {
  workoutId: string;
  exerciseSlug: string;
  setNumber: number;
  setType: SetType;
  weightKg: number | null;
  reps: number | null;
  durationSeconds: number | null;
  distanceM: number | null;
}

export interface StatsExercise {
  name: string;
  primaryMuscle: Muscle;
  secondaryMuscles: readonly Muscle[];
  trackingType: TrackingType;
}

export type ExerciseLookup = (slug: string) => StatsExercise | null;

export const SECONDARY_SHARE = 0.5;

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Total training time: "45 min", "3 h 5 min". */
export function formatHours(seconds: number): string {
  const m = Math.round(Math.max(0, seconds) / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

/** A working set that was actually done. */
export function isWorkingSet(s: StatsSet, type: TrackingType): boolean {
  return s.setType !== "warmup" && isPerformed(type, s);
}

/** Monday (ISO date) of the week containing `date`. */
export function weekStart(date: string): string {
  return addDays(date, 1 - isoWeekdayOf(date));
}

/** The Mondays of the last `count` weeks, oldest first, ending with the week containing `today`. */
export function lastWeeks(today: string, count: number): string[] {
  const monday = weekStart(today);
  return Array.from({ length: count }, (_, i) => addDays(monday, -7 * (count - 1 - i)));
}

export interface MuscleShare {
  muscle: Muscle;
  sets: number;
  /** 0–1 of all counted muscle sets. */
  share: number;
}

function typeOf(lookup: ExerciseLookup, slug: string): TrackingType {
  return lookup(slug)?.trackingType ?? "weight_reps";
}

/** Sets per muscle (primary 1, secondary 0.5), biggest first. Unknown and cardio exercises are skipped. */
export function muscleSplit(sets: readonly StatsSet[], lookup: ExerciseLookup): MuscleShare[] {
  const totals = new Map<Muscle, number>();
  for (const s of sets) {
    const ex = lookup(s.exerciseSlug);
    if (!ex || ex.primaryMuscle === "cardio" || !isWorkingSet(s, ex.trackingType)) continue;
    totals.set(ex.primaryMuscle, (totals.get(ex.primaryMuscle) ?? 0) + 1);
    for (const m of ex.secondaryMuscles) if (m !== "cardio" && m !== ex.primaryMuscle) totals.set(m, (totals.get(m) ?? 0) + SECONDARY_SHARE);
  }
  const all = [...totals.values()].reduce((a, b) => a + b, 0);
  return [...totals]
    .map(([muscle, n]) => ({ muscle, sets: round1(n), share: all > 0 ? n / all : 0 }))
    .sort((a, b) => b.sets - a.sets || a.muscle.localeCompare(b.muscle));
}

/** Only the sets of workouts whose date is within [from, to]. */
export function setsBetween(workouts: readonly StatsWorkout[], sets: readonly StatsSet[], from: string, to: string): StatsSet[] {
  const ids = new Set(workouts.filter((w) => w.date >= from && w.date <= to).map((w) => w.id));
  return sets.filter((s) => ids.has(s.workoutId));
}

export interface WeekMuscleSets {
  week: string;
  sets: Partial<Record<Muscle, number>>;
}

/** Sets per muscle for each week (Mondays given oldest first). */
export function weeklyMuscleSets(weeks: readonly string[], workouts: readonly StatsWorkout[], sets: readonly StatsSet[], lookup: ExerciseLookup): WeekMuscleSets[] {
  return weeks.map((week) => {
    const split = muscleSplit(setsBetween(workouts, sets, week, addDays(week, 6)), lookup);
    return { week, sets: Object.fromEntries(split.map((m) => [m.muscle, m.sets])) };
  });
}

export interface Totals {
  workouts: number;
  durationSeconds: number;
  volumeKg: number;
  sets: number;
}

/** Workouts, time, volume (weight × reps for load types) and working sets. */
export function totalsFor(workouts: readonly StatsWorkout[], sets: readonly StatsSet[], lookup: ExerciseLookup): Totals {
  const ids = new Set(workouts.map((w) => w.id));
  let volume = 0;
  let count = 0;
  for (const s of sets) {
    if (!ids.has(s.workoutId)) continue;
    const type = typeOf(lookup, s.exerciseSlug);
    if (!isWorkingSet(s, type)) continue;
    count++;
    volume += setVolumeKg(type, s);
  }
  return {
    workouts: workouts.length,
    durationSeconds: workouts.reduce((t, w) => t + Math.max(0, w.durationSeconds ?? 0), 0),
    volumeKg: Math.round(volume),
    sets: count,
  };
}

export interface WeekTotals extends Totals {
  week: string;
}

/** Totals for each week (Mondays given oldest first); weeks with no workouts are zeros. */
export function weeklyTotals(weeks: readonly string[], workouts: readonly StatsWorkout[], sets: readonly StatsSet[], lookup: ExerciseLookup): WeekTotals[] {
  return weeks.map((week) => {
    const end = addDays(week, 6);
    return { week, ...totalsFor(workouts.filter((w) => w.date >= week && w.date <= end), sets, lookup) };
  });
}

/**
 * Personal records set in each workout, worked out in order over the whole history: a set is a record
 * when it beats every earlier workout and earlier sets in the same workout (same rules as the workout
 * summary). Returns workout id → number of records (each record kind per exercise counts once).
 */
export function recordsPerWorkout(workouts: readonly StatsWorkout[], sets: readonly StatsSet[], lookup: ExerciseLookup): Map<string, number> {
  const ordered = [...workouts].sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  const bySlugAndWorkout = new Map<string, StatsSet[]>();
  const slugsOf = new Map<string, Set<string>>();
  for (const s of sets) {
    const k = `${s.workoutId}|${s.exerciseSlug}`;
    const list = bySlugAndWorkout.get(k);
    if (list) list.push(s);
    else bySlugAndWorkout.set(k, [s]);
    const slugs = slugsOf.get(s.workoutId) ?? new Set<string>();
    slugs.add(s.exerciseSlug);
    slugsOf.set(s.workoutId, slugs);
  }
  const history = new Map<string, RecordSet[]>();
  const out = new Map<string, number>();
  for (const w of ordered) {
    let n = 0;
    for (const slug of slugsOf.get(w.id) ?? []) {
      const type = typeOf(lookup, slug);
      const mine = (bySlugAndWorkout.get(`${w.id}|${slug}`) ?? []).sort((a, b) => a.setNumber - b.setNumber);
      const earlier = history.get(slug) ?? [];
      const marks = markRecords(mine, earlier.length ? bestsFrom(earlier, type) : undefined, type);
      n += new Set(marks.flat()).size;
      history.set(slug, [...earlier, ...mine]);
    }
    out.set(w.id, n);
  }
  return out;
}

export interface TopExercise {
  slug: string;
  name: string;
  sets: number;
  workouts: number;
  volumeKg: number;
}

/**
 * Exercises with the most working sets (then volume), at most `limit`. With `sortBy = "volume"`: the most volume
 * (then sets), leaving out exercises that have no volume (bodyweight, timed, cardio).
 */
export function topExercises(workouts: readonly StatsWorkout[], sets: readonly StatsSet[], lookup: ExerciseLookup, limit = 5, sortBy: "sets" | "volume" = "sets"): TopExercise[] {
  const ids = new Set(workouts.map((w) => w.id));
  const by = new Map<string, { sets: number; workouts: Set<string>; volume: number }>();
  for (const s of sets) {
    if (!ids.has(s.workoutId)) continue;
    const type = typeOf(lookup, s.exerciseSlug);
    if (!isWorkingSet(s, type)) continue;
    const e = by.get(s.exerciseSlug) ?? { sets: 0, workouts: new Set<string>(), volume: 0 };
    e.sets++;
    e.workouts.add(s.workoutId);
    e.volume += setVolumeKg(type, s);
    by.set(s.exerciseSlug, e);
  }
  return [...by]
    .map(([slug, e]) => ({ slug, name: lookup(slug)?.name ?? slug, sets: e.sets, workouts: e.workouts.size, volumeKg: Math.round(e.volume) }))
    .filter((e) => sortBy === "sets" || e.volumeKg > 0)
    .sort((a, b) => (sortBy === "sets" ? b.sets - a.sets || b.volumeKg - a.volumeKg : b.volumeKg - a.volumeKg || b.sets - a.sets) || a.name.localeCompare(b.name))
    .slice(0, limit);
}

/** "2026-11" → first and last ISO date of that month. */
export function monthRange(month: string): { from: string; to: string } {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, "0")}` };
}

/** Month before/after "2026-11". */
export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export interface MonthSummary extends Totals {
  records: number;
}

export interface MonthlyReport {
  month: string;
  current: MonthSummary;
  previous: MonthSummary;
  /** current − previous for each number. */
  change: MonthSummary;
  topExercises: TopExercise[];
  muscles: MuscleShare[];
  /** Days in the month with a workout (for the little calendar). */
  workoutDays: string[];
}

/**
 * The monthly report: totals for the month, the same totals for the month before and the change,
 * top exercises and the muscle split. `workouts` and `sets` should cover all history up to the end of
 * the month so records are judged against everything that came before.
 */
export function monthlyReport(month: string, workouts: readonly StatsWorkout[], sets: readonly StatsSet[], lookup: ExerciseLookup): MonthlyReport {
  const records = recordsPerWorkout(workouts, sets, lookup);
  const summary = (m: string): { summary: MonthSummary; inMonth: StatsWorkout[] } => {
    const { from, to } = monthRange(m);
    const inMonth = workouts.filter((w) => w.date >= from && w.date <= to);
    return {
      inMonth,
      summary: { ...totalsFor(inMonth, sets, lookup), records: inMonth.reduce((t, w) => t + (records.get(w.id) ?? 0), 0) },
    };
  };
  const cur = summary(month);
  const prev = summary(shiftMonth(month, -1));
  const c = cur.summary;
  const p = prev.summary;
  const ids = new Set(cur.inMonth.map((w) => w.id));
  return {
    month,
    current: c,
    previous: p,
    change: {
      workouts: c.workouts - p.workouts,
      durationSeconds: c.durationSeconds - p.durationSeconds,
      volumeKg: c.volumeKg - p.volumeKg,
      sets: c.sets - p.sets,
      records: c.records - p.records,
    },
    topExercises: topExercises(cur.inMonth, sets, lookup),
    muscles: muscleSplit(
      sets.filter((s) => ids.has(s.workoutId)),
      lookup,
    ),
    workoutDays: [...new Set(cur.inMonth.map((w) => w.date))].sort(),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Ranges, body map levels, the year calendar and the year in review (Phase 15).

/** Statistics period choices: days, 12 months, or everything. */
export const STATS_RANGES = ["7", "30", "90", "365", "all"] as const;
export type StatsRange = (typeof STATS_RANGES)[number];

/** First day (ISO) of the period ending `today`; undefined for all time. */
export function rangeStart(range: StatsRange, today: string): string | undefined {
  return range === "all" ? undefined : addDays(today, -(Number(range) - 1));
}

/** "last 7 days", "last 12 months", "all time" (for headings). */
export function rangeLabel(range: StatsRange): string {
  return range === "all" ? "all time" : range === "365" ? "last 12 months" : `last ${range} days`;
}

/** Number of colour steps on the body map (0 = not trained). */
export const SHARE_LEVELS = 4;

/** A muscle's share of sets as a body-map level 1–4, relative to the most trained muscle; 0 when untrained. */
export function shareLevel(share: number, maxShare: number): number {
  if (!(share > 0) || !(maxShare > 0)) return 0;
  return Math.min(SHARE_LEVELS, Math.max(1, Math.ceil((share / maxShare) * SHARE_LEVELS)));
}

export type FirstDay = "mon" | "sun";

/** First day (ISO) of the week containing `date`, weeks starting on Monday or Sunday. */
export function weekStartOn(date: string, first: FirstDay): string {
  const iso = isoWeekdayOf(date);
  return addDays(date, first === "sun" ? -(iso % 7) : 1 - iso);
}

/** The longest run of consecutive weeks that each have at least one workout. */
export function longestWeekStreak(dates: readonly string[], first: FirstDay): number {
  const weeks = [...new Set(dates.map((d) => weekStartOn(d, first)))].sort();
  let best = 0;
  let run = 0;
  for (let i = 0; i < weeks.length; i++) {
    run = i > 0 && addDays(weeks[i - 1], 7) === weeks[i] ? run + 1 : 1;
    best = Math.max(best, run);
  }
  return best;
}

/** Heat-map step for a day: 0 none, 1, 2, 3 for three or more workouts. */
export function heatLevel(count: number): number {
  return Math.max(0, Math.min(3, Math.floor(count)));
}

export interface YearDay {
  date: string;
  count: number;
}

export interface YearMonth {
  month: string;
  /** Rows of 7 (in the chosen week order); null outside the month. */
  weeks: (YearDay | null)[][];
  workouts: number;
}

/** "2026" → its first and last day. */
export function yearRange(year: string): { from: string; to: string } {
  return { from: `${year}-01-01`, to: `${year}-12-31` };
}

const monthsOf = (year: string) => Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`);

/** Twelve month grids for a year with the number of workouts on each day (one date per workout). */
export function yearCalendar(year: string, workoutDates: readonly string[], first: FirstDay): YearMonth[] {
  const counts = new Map<string, number>();
  for (const d of workoutDates) if (d.startsWith(`${year}-`)) counts.set(d, (counts.get(d) ?? 0) + 1);
  return monthsOf(year).map((month) => {
    let workouts = 0;
    const weeks = monthGrid(month, first).map((row) =>
      row.map((date) => {
        if (!date) return null;
        const count = counts.get(date) ?? 0;
        workouts += count;
        return { date, count };
      }),
    );
    return { month, weeks, workouts };
  });
}

export interface MonthTotals extends Totals {
  month: string;
}

export interface YearReview {
  year: string;
  totals: MonthSummary;
  months: MonthTotals[];
  /** Most working sets (then volume, then name). */
  favourite: TopExercise | null;
  topExercises: TopExercise[];
  /** Most workouts (then volume, then the earlier month); null when the year is empty. */
  bestMonth: MonthTotals | null;
  longestStreakWeeks: number;
  muscles: MuscleShare[];
  /** Personal records set this year (judged against everything before). */
  records: number;
}

/**
 * Year in review, worked out from rows (never stored). `workouts` and `sets` should cover all history up to the end
 * of the year so records are judged against everything that came before.
 */
export function yearInReview(year: string, workouts: readonly StatsWorkout[], sets: readonly StatsSet[], lookup: ExerciseLookup, first: FirstDay): YearReview {
  const { from, to } = yearRange(year);
  const inYear = workouts.filter((w) => w.date >= from && w.date <= to);
  const ids = new Set(inYear.map((w) => w.id));
  const yearSets = sets.filter((s) => ids.has(s.workoutId));
  const recordsBy = recordsPerWorkout(workouts, sets, lookup);
  const records = inYear.reduce((t, w) => t + (recordsBy.get(w.id) ?? 0), 0);
  const months = monthsOf(year).map((month) => {
    const r = monthRange(month);
    return { month, ...totalsFor(inYear.filter((w) => w.date >= r.from && w.date <= r.to), yearSets, lookup) };
  });
  const bestMonth = months.filter((m) => m.workouts > 0).sort((a, b) => b.workouts - a.workouts || b.volumeKg - a.volumeKg || a.month.localeCompare(b.month))[0] ?? null;
  const top = topExercises(inYear, yearSets, lookup, 5);
  return {
    year,
    totals: { ...totalsFor(inYear, yearSets, lookup), records },
    months,
    favourite: top[0] ?? null,
    topExercises: top,
    bestMonth,
    longestStreakWeeks: longestWeekStreak(
      inYear.map((w) => w.date),
      first,
    ),
    muscles: muscleSplit(yearSets, lookup),
    records,
  };
}
