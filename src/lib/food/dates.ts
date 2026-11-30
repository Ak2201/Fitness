import { addDays, parseISODate } from "@/lib/nutrition";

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
