import { addDays } from "@/lib/nutrition";
import { linearTrend, rollingAverage, type Trend, type WeighIn } from "./weight";

export type Range = "30" | "90" | "all";

export interface WeightRow {
  date: string;
  /** Days since epoch (for an evenly spaced time axis). */
  t: number;
  weight: number;
  avg: number;
  /** Trend line value, only within the trend window. */
  trend: number | null;
}

export const dayNumber = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / 86_400_000);
export const dateFromDay = (t: number) => new Date(t * 86_400_000).toISOString().slice(0, 10);

/** Rows for the weight chart in a date range: weigh-ins, 7-day average (from all data), and the trend line. */
export function buildWeightSeries(entries: readonly WeighIn[], range: Range, today: string): { rows: WeightRow[]; trend: Trend | null } {
  const averages = new Map(rollingAverage(entries).map((a) => [a.date, a.avgKg]));
  const trend = linearTrend(entries, today);
  const from = range === "all" ? "0000-01-01" : addDays(today, -(Number(range) - 1));

  const rows = [...entries]
    .filter((e) => e.date >= from && e.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((e) => {
      let trendValue: number | null = null;
      if (trend && e.date >= trend.start.date && e.date <= trend.end.date) {
        const span = dayNumber(trend.end.date) - dayNumber(trend.start.date);
        const f = span === 0 ? 0 : (dayNumber(e.date) - dayNumber(trend.start.date)) / span;
        trendValue = Math.round((trend.start.weightKg + f * (trend.end.weightKg - trend.start.weightKg)) * 10) / 10;
      }
      return { date: e.date, t: dayNumber(e.date), weight: e.weightKg, avg: averages.get(e.date)!, trend: trendValue };
    });
  return { rows, trend };
}

/** Y-axis bounds that include the target and leave a little room. */
export function weightDomain(rows: readonly WeightRow[], target: number | null): [number, number] {
  const vals = rows.flatMap((r) => [r.weight, r.avg]);
  if (target !== null) vals.push(target);
  if (vals.length === 0) return [0, 100];
  return [Math.floor(Math.min(...vals) - 1), Math.ceil(Math.max(...vals) + 1)];
}
