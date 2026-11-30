import { addDays, parseISODate } from "@/lib/nutrition";

export interface WeighIn {
  date: string;
  weightKg: number;
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const dayIndex = (iso: string) => Math.round(parseISODate(iso).getTime() / 86_400_000);

/** For each weigh-in date: the mean of weigh-ins in the 7 days ending on that date. Input in any order. */
export function rollingAverage(entries: readonly WeighIn[], windowDays = 7): { date: string; avgKg: number }[] {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  return sorted.map((e) => {
    const from = addDays(e.date, -(windowDays - 1));
    const inWindow = sorted.filter((x) => x.date >= from && x.date <= e.date);
    return { date: e.date, avgKg: round1(inWindow.reduce((t, x) => t + x.weightKg, 0) / inWindow.length) };
  });
}

export interface Trend {
  kgPerWeek: number;
  /** End points of the fitted line, for drawing it. */
  start: WeighIn;
  end: WeighIn;
  points: number;
}

/**
 * Least-squares line through weigh-ins from the last `windowDays` days (ending `today`).
 * Needs at least 3 weigh-ins spanning at least 7 days; otherwise null.
 */
export function linearTrend(entries: readonly WeighIn[], today: string, windowDays = 28): Trend | null {
  const from = addDays(today, -(windowDays - 1));
  const pts = entries.filter((e) => e.date >= from && e.date <= today).sort((a, b) => a.date.localeCompare(b.date));
  if (pts.length < 3) return null;
  const x0 = dayIndex(pts[0].date);
  const xs = pts.map((p) => dayIndex(p.date) - x0);
  if (xs[xs.length - 1] < 6) return null;

  const n = pts.length;
  const mx = xs.reduce((t, x) => t + x, 0) / n;
  const my = pts.reduce((t, p) => t + p.weightKg, 0) / n;
  let num = 0;
  let den = 0;
  xs.forEach((x, i) => {
    num += (x - mx) * (pts[i].weightKg - my);
    den += (x - mx) ** 2;
  });
  const slope = num / den; // kg per day
  const intercept = my - slope * mx;
  const lastX = xs[xs.length - 1];

  return {
    kgPerWeek: Math.round(slope * 7 * 100) / 100,
    start: { date: pts[0].date, weightKg: round1(intercept) },
    end: { date: pts[n - 1].date, weightKg: round1(intercept + slope * lastX) },
    points: n,
  };
}
