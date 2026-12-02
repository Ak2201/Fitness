import { formatBodyWeight, type WeightUnit } from "@/lib/units";
import { addDays } from "@/lib/nutrition";

/**
 * The weekly check-in: what happened Monday–Sunday (or Monday–today for the current week), and
 * the wins and watch-outs, all decided here. The AI only puts these numbers into words.
 */
export type Goal = "lose" | "maintain" | "gain";

export interface WeekInput {
  weekStart: string;
  today: string;
  goal: Goal;
  /** Logged food per day (days with no food are absent). */
  food: Record<string, { kcal: number; protein: number }>;
  targetFor: (date: string) => { calories: number; proteinG: number };
  /** Weigh-ins covering at least this week and the one before. */
  weighIns: { date: string; weightKg: number }[];
  /** ISO weekdays (1 = Monday) you planned to train. */
  gymDays: number[];
  workoutsDone: { date: string; name: string }[];
  activeKcal: Record<string, number>;
  waist: { latest: { date: string; cm: number }; previous: { date: string; cm: number } | null } | null;
  /** Unit for the weight wording (numbers stay kg). */
  weightUnit?: WeightUnit;
}

export interface WeekSummary {
  range: { start: string; end: string; complete: boolean; days: number };
  food: { daysLogged: number; daysCounted: number; avgKcal: number | null; avgTarget: number; diffKcal: number | null; avgProtein: number | null; proteinTarget: number; proteinDays: number };
  weight: { avgKg: number | null; previousAvgKg: number | null; changeKg: number | null; weighIns: number };
  training: { done: number; planned: number; names: string[] };
  activity: { avgActiveKcal: number | null; days: number };
  waist: { cm: number; changeCm: number | null } | null;
  wins: string[];
  watch: string[];
}

const round = (n: number, dp = 0) => Math.round(n * 10 ** dp) / 10 ** dp;
const mean = (xs: number[]) => (xs.length ? xs.reduce((t, x) => t + x, 0) / xs.length : null);
const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
const isoWeekday = (iso: string) => ((new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;

export function mondayOf(date: string): string {
  return addDays(date, -(isoWeekday(date) - 1));
}

export function weekRange(weekStart: string, today: string): WeekSummary["range"] {
  const sunday = addDays(weekStart, 6);
  const complete = sunday < today;
  const end = complete ? sunday : today;
  const days = Math.round((Date.parse(`${end}T12:00:00Z`) - Date.parse(`${weekStart}T12:00:00Z`)) / 86_400_000) + 1;
  return { start: weekStart, end, complete, days };
}

const datesIn = (start: string, end: string) => {
  const out: string[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
  return out;
};

export function weeklySummary(input: WeekInput): WeekSummary {
  const range = weekRange(input.weekStart, input.today);
  const dates = datesIn(range.start, range.end);

  // Food: averages over logged days only (an unlogged day isn't a zero-calorie day). In a week still
  // in progress, today isn't over yet, so it's left out (unless it's the only day so far).
  const foodDates = !range.complete && dates.length > 1 ? dates.slice(0, -1) : dates;
  const logged = foodDates.filter((d) => input.food[d]);
  const targets = foodDates.map(input.targetFor);
  const loggedTargets = logged.map(input.targetFor);
  const avgKcal = mean(logged.map((d) => input.food[d].kcal));
  const avgProtein = mean(logged.map((d) => input.food[d].protein));
  const avgTarget = round(mean((loggedTargets.length ? loggedTargets : targets).map((t) => t.calories)) ?? 0);
  const proteinTarget = round(mean(targets.map((t) => t.proteinG)) ?? 0);
  const proteinDays = logged.filter((d) => input.food[d].protein >= input.targetFor(d).proteinG * 0.9).length;
  const food = {
    daysLogged: logged.length,
    daysCounted: foodDates.length,
    avgKcal: avgKcal === null ? null : round(avgKcal),
    avgTarget,
    diffKcal: avgKcal === null ? null : round(avgKcal - avgTarget),
    avgProtein: avgProtein === null ? null : round(avgProtein),
    proteinTarget,
    proteinDays,
  };

  // Weight: this week's average vs the 7 days before it.
  const inWeek = input.weighIns.filter((w) => w.date >= range.start && w.date <= range.end);
  const prevStart = addDays(range.start, -7);
  const before = input.weighIns.filter((w) => w.date >= prevStart && w.date < range.start);
  const avgKg = mean(inWeek.map((w) => w.weightKg));
  const previousAvgKg = mean(before.map((w) => w.weightKg));
  const weight = {
    avgKg: avgKg === null ? null : round(avgKg, 1),
    previousAvgKg: previousAvgKg === null ? null : round(previousAvgKg, 1),
    changeKg: avgKg !== null && previousAvgKg !== null ? round(avgKg - previousAvgKg, 1) : null,
    weighIns: inWeek.length,
  };

  const done = input.workoutsDone.filter((w) => w.date >= range.start && w.date <= range.end);
  const training = { done: done.length, planned: dates.filter((d) => input.gymDays.includes(isoWeekday(d))).length, names: done.map((w) => w.name) };

  const active = dates.filter((d) => input.activeKcal[d] !== undefined);
  const activity = { avgActiveKcal: active.length ? round(mean(active.map((d) => input.activeKcal[d]))!) : null, days: active.length };

  const waist = input.waist
    ? { cm: input.waist.latest.cm, changeCm: input.waist.previous ? round(input.waist.latest.cm - input.waist.previous.cm, 1) : null }
    : null;

  const wins: string[] = [];
  const watch: string[] = [];
  const counted = food.daysCounted;
  if (food.daysLogged >= Math.max(1, counted - 1)) wins.push(`Logged food ${food.daysLogged} of ${counted} ${counted === 1 ? "day" : "days"}.`);
  else if (food.daysLogged < Math.ceil(counted * 0.6)) watch.push(`Food logged on ${food.daysLogged} of ${counted} days, so the calorie numbers are rough.`);
  if (food.diffKcal !== null) {
    if (Math.abs(food.diffKcal) <= 100) wins.push(`Calories on target (${fmt(food.avgKcal!)} kcal a day on average).`);
    else if (food.diffKcal > 200) watch.push(`Averaged ${fmt(food.diffKcal)} kcal a day over target on logged days.`);
    else if (food.diffKcal < -300) watch.push(`Averaged ${fmt(-food.diffKcal)} kcal a day under target. Eating too little makes training harder.`);
  }
  if (food.avgProtein !== null) {
    if (food.proteinDays === food.daysLogged) wins.push("Protein close to target every day.");
    else if (food.avgProtein < food.proteinTarget * 0.85) watch.push(`Protein averaged ${fmt(food.avgProtein)} g against ${fmt(food.proteinTarget)} g.`);
  }
  if (training.planned > 0) {
    if (training.done >= training.planned) wins.push(`All ${training.planned} planned ${training.planned === 1 ? "session" : "sessions"} done.`);
    else watch.push(`${training.done} of ${training.planned} planned sessions done. Missed ones move to your next gym day.`);
  }
  if (weight.changeKg !== null && weight.changeKg !== 0) {
    const dir = weight.changeKg < 0 ? "down" : "up";
    const text = `Weekly average weight ${dir} ${formatBodyWeight(Math.abs(weight.changeKg), input.weightUnit ?? "kg")}.`;
    const wanted = (input.goal === "lose" && weight.changeKg < 0) || (input.goal === "gain" && weight.changeKg > 0);
    if (wanted) wins.push(text);
    else if (input.goal !== "maintain" && Math.abs(weight.changeKg) > 0.3) watch.push(`${text.slice(0, -1)}. One week can be water; watch the trend.`);
  }
  if (waist?.changeCm !== null && waist?.changeCm !== undefined) {
    if ((input.goal !== "gain" && waist.changeCm < 0) || (input.goal === "gain" && waist.changeCm <= 0)) wins.push(`Waist ${waist.changeCm < 0 ? "down" : "steady at"} ${Math.abs(waist.changeCm) || waist.cm} cm.`);
  }

  return { range, food, weight, training, activity, waist, wins, watch };
}
