import { isValidTimeZone } from "@/lib/time/zone";

/** Longest workout that can be stored (matches the database check on duration_seconds). */
export const MAX_DURATION_SECONDS = 86_400;

const zoneOr = (tz: string | undefined) => (tz && isValidTimeZone(tz) ? tz : "UTC");

function partsIn(instant: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instant);
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour") % 24, minute: get("minute"), second: get("second") };
}

/** How far ahead of UTC the zone's wall clock is at `instant`, in ms. */
function offsetMs(instant: Date, timeZone: string): number {
  const p = partsIn(instant, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/** The instant a wall-clock date (YYYY-MM-DD) and time (HH:MM) mean in `timeZone` (UTC if missing/invalid). */
export function zonedToUtc(date: string, time: string, timeZone: string | undefined): Date {
  const zone = zoneOr(timeZone);
  const [y, m, d] = date.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  const wall = Date.UTC(y, m - 1, d, h, mi);
  let guess = wall - offsetMs(new Date(wall), zone);
  // Around a clock change the offset at the guess can differ from the one at the wall time.
  const second = wall - offsetMs(new Date(guess), zone);
  if (second !== guess) guess = second;
  return new Date(guess);
}

/** Local date (YYYY-MM-DD) and time (HH:MM) of `instant` in `timeZone`, for filling the edit form. */
export function localParts(instant: Date, timeZone: string | undefined): { date: string; time: string } {
  const p = partsIn(instant, zoneOr(timeZone));
  const two = (n: number) => String(n).padStart(2, "0");
  return { date: `${p.year}-${two(p.month)}-${two(p.day)}`, time: `${two(p.hour)}:${two(p.minute)}` };
}

/** Whole minutes shown in the form for a stored duration (at least 1). */
export const durationMinutesOf = (seconds: number) => Math.max(1, Math.round(seconds / 60));

export interface EditedTimesInput {
  date: string;
  startTime: string;
  durationMinutes: number;
  timeZone: string | undefined;
  /** The user's local date (server-side, from their time zone). */
  today: string;
  now: Date;
  /** What's stored now. performedOn is the workout's date (shown in the form, so it's what "unchanged" compares). */
  current: { startedAt: string; durationSeconds: number | null; performedOn?: string };
}

export type EditedTimes =
  | { ok: true; unchanged: true }
  | {
      ok: true;
      unchanged: false;
      values: { performed_on: string; started_at: string; finished_at: string; duration_seconds: number };
    }
  | { ok: false; fieldErrors: Record<string, string> };

/**
 * New date, start, finish and duration for a finished workout from the edit form. The date can't be
 * after the user's today, the workout can't start or end in the future, and it lasts 1 minute to 24 hours.
 * If the form still shows the stored values (to the minute), nothing changes, so seconds stay as logged.
 */
export function planEditedTimes(input: EditedTimesInput): EditedTimes {
  const { date, startTime, durationMinutes, timeZone, today, now, current } = input;
  const fieldErrors: Record<string, string> = {};
  if (!Number.isInteger(durationMinutes) || durationMinutes < 1) fieldErrors.durationMinutes = "A workout lasts at least a minute";
  else if (durationMinutes * 60 > MAX_DURATION_SECONDS) fieldErrors.durationMinutes = "A workout can't last more than 24 hours";
  if (date > today) fieldErrors.date = "That date is in the future";
  if (Object.keys(fieldErrors).length) return { ok: false, fieldErrors };

  const stored = localParts(new Date(current.startedAt), timeZone);
  if (
    (current.performedOn ?? stored.date) === date &&
    stored.time === startTime &&
    current.durationSeconds !== null &&
    durationMinutesOf(current.durationSeconds) === durationMinutes
  ) {
    return { ok: true, unchanged: true };
  }

  const start = zonedToUtc(date, startTime, timeZone);
  const durationSeconds = durationMinutes * 60;
  const finish = new Date(start.getTime() + durationSeconds * 1000);
  if (start.getTime() > now.getTime()) return { ok: false, fieldErrors: { startTime: "That start time is in the future" } };
  if (finish.getTime() > now.getTime()) return { ok: false, fieldErrors: { durationMinutes: "That would end in the future" } };
  return {
    ok: true,
    unchanged: false,
    values: { performed_on: date, started_at: start.toISOString(), finished_at: finish.toISOString(), duration_seconds: durationSeconds },
  };
}
