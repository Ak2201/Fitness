import { addDays, parseISODate } from "@/lib/nutrition";
import { isoWeekdayOf } from "@/lib/training/queue";

/** "Today" / "Yesterday" / "Tomorrow" / "Mon, 30 Nov" */
export function dayLabel(date: string, today: string): string {
  if (date === today) return "Today";
  if (date === addDays(today, -1)) return "Yesterday";
  if (date === addDays(today, 1)) return "Tomorrow";
  return parseISODate(date).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

/** A valid ?date= within the last year (up to tomorrow), else today. */
export function resolveDayParam(param: unknown, today: string): string {
  if (typeof param !== "string") return today;
  try {
    parseISODate(param);
  } catch {
    return today;
  }
  return param >= addDays(today, -365) && param <= addDays(today, 1) ? param : today;
}

const WEEKDAY_LETTERS = ["M", "T", "W", "T", "F", "S", "S"];

export interface StripDay {
  date: string;
  /** "M", "T", … for the strip. */
  letter: string;
  /** Day of the month, e.g. 2. */
  day: number;
  isToday: boolean;
  isSelected: boolean;
  /** Days after today can't be opened. */
  isFuture: boolean;
  logged: boolean;
}

/** Monday–Sunday around the selected date, with a dot for days that have food logged. */
export function weekStrip(selected: string, today: string, loggedDays: ReadonlySet<string>): StripDay[] {
  const monday = addDays(selected, 1 - isoWeekdayOf(selected));
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(monday, i);
    return {
      date,
      letter: WEEKDAY_LETTERS[i],
      day: Number(date.slice(8, 10)),
      isToday: date === today,
      isSelected: date === selected,
      isFuture: date > today,
      logged: loggedDays.has(date),
    };
  });
}
