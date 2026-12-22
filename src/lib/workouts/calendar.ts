import { addDays } from "@/lib/nutrition";
import { isoWeekdayOf } from "@/lib/training/queue";

/** `weeks` rows of Mon–Sun dates, the last row being the week containing `today`. */
export function calendarWeeks(today: string, weeks = 5): string[][] {
  const monday = addDays(today, 1 - isoWeekdayOf(today));
  const first = addDays(monday, -7 * (weeks - 1));
  return Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(first, w * 7 + d)));
}

/** Consecutive weeks (ending this week or last week) with at least one finished workout. */
export function weekStreak(today: string, workoutDates: readonly string[]): number {
  const days = new Set(workoutDates);
  const monday = addDays(today, 1 - isoWeekdayOf(today));
  const hasWorkout = (weekStart: string) => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)).some((d) => days.has(d));
  let start = hasWorkout(monday) ? monday : addDays(monday, -7); // this week may not have one yet
  let n = 0;
  while (hasWorkout(start) && n < 520) {
    n++;
    start = addDays(start, -7);
  }
  return n;
}

/** Rows of 7 days for a month ("YYYY-MM"), Mon–Sun or Sun–Sat; cells outside the month are null. */
export function monthGrid(month: string, firstDay: "mon" | "sun" = "mon"): (string | null)[][] {
  const first = `${month}-01`;
  const days = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  const lead = firstDay === "sun" ? isoWeekdayOf(first) % 7 : isoWeekdayOf(first) - 1;
  const cells: (string | null)[] = [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => addDays(first, i))];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}
