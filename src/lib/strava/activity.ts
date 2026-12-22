import { metFor, estimateActivityKcal, type ActivityType } from "@/lib/activity/met";
import { APP_NAME } from "@/lib/config";
import { isValidTimeZone } from "@/lib/time/zone";
import type { NewActivity, StravaActivity } from "./api";

/**
 * What goes to Strava and what comes back, as pure functions.
 *
 * Upload: a finished workout becomes one manual weight-training activity: its name, local start time, elapsed time and
 * a short description listing the exercises with their best sets. Never body weight, food or other health numbers.
 *
 * Import: Strava activity summaries become activity_logs rows (source 'strava', external id "strava-<id>"), using
 * Strava's calories when it gives them, else the MET estimate used for manual activities.
 */

/**
 * While an upload is in flight, workout_logs.strava_activity_id holds a claim: minus the claim time in Unix seconds.
 * Real Strava ids are positive, so any negative value means "being sent" and blocks a second upload. A claim older than
 * CLAIM_STALE_SECONDS (the upload was cut off) may be taken over, so a workout can't stay stuck as "sending".
 */
export const CLAIM_STALE_SECONDS = 600;
export const pendingClaim = (now: Date) => -Math.max(1, Math.floor(now.getTime() / 1000));
export const isPendingStrava = (id: number | null | undefined): id is number => typeof id === "number" && id < 0;
export const isStaleClaim = (id: number, now: Date) => isPendingStrava(id) && now.getTime() / 1000 + id > CLAIM_STALE_SECONDS;
export const STRAVA_SPORT_TYPE = "WeightTraining";
const MAX_EXERCISE_LINES = 20;

export interface WorkoutForStrava {
  name: string;
  /** ISO instant. */
  startedAt: string;
  elapsedSeconds: number;
  /** In workout order, already formatted in the user's units (from buildShareCard). */
  exercises: { name: string; detail: string; best: string | null }[];
}

/** "YYYY-MM-DDTHH:mm:ss" for `iso` in `zone` (UTC when unknown); null for an invalid date. */
export function localWallClock(iso: string, zone: string | undefined): string | null {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: isValidTimeZone(zone) ? zone : "UTC",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(t));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}:${get("second")}`;
}

export function buildWorkoutActivity(w: WorkoutForStrava, zone: string | undefined): NewActivity | null {
  const start = localWallClock(w.startedAt, zone);
  const elapsed = Math.round(w.elapsedSeconds);
  if (!start || !Number.isFinite(elapsed) || elapsed < 1 || elapsed >= 86_400) return null;
  const shown = w.exercises.slice(0, MAX_EXERCISE_LINES);
  const lines = shown.map((e) => `${e.name.slice(0, 80)}: ${e.detail}${e.best ? `, best ${e.best}` : ""}`);
  if (w.exercises.length > shown.length) lines.push(`+ ${w.exercises.length - shown.length} more`);
  lines.push("", `Logged with ${APP_NAME}`);
  // Local wall-clock time; written with a "Z" the way Strava itself writes start_date_local.
  return { name: w.name.trim().slice(0, 100) || "Workout", sport_type: STRAVA_SPORT_TYPE, start_date_local: `${start}Z`, elapsed_time: elapsed, description: lines.join("\n") };
}

const SPORT_TYPES: [RegExp, ActivityType][] = [
  [/^(Run|TrailRun|VirtualRun)$/, "running"],
  [/Ride$|^Handcycle$|^Velomobile$/, "cycling"],
  [/^(Walk|Hike)$/, "walking"],
  [/^Swim$/, "swimming"],
  [/Rowing$/, "rowing"],
  [/^Elliptical$/, "elliptical"],
  [/^(HighIntensityIntervalTraining|Crossfit)$/, "hiit"],
  [/^Badminton$/, "badminton"],
  [/^WeightTraining$/, "strength"],
  [/^(Yoga|Pilates)$/, "yoga"],
];

export function activityTypeFor(sportType: string | undefined): ActivityType {
  if (!sportType) return "other";
  return SPORT_TYPES.find(([re]) => re.test(sportType))?.[1] ?? "other";
}

export interface StravaActivityRow {
  performed_on: string;
  started_at: string;
  type: ActivityType;
  name: string | null;
  duration_min: number;
  calories: number;
  calories_estimated: boolean;
  met: number | null;
  source: "strava";
  external_id: string;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** One Strava summary as an activity row, or null when it doesn't fit the table (no time, over a day, odd calories). */
export function mapStravaActivity(a: StravaActivity, weightKg: number | null): StravaActivityRow | null {
  // Strava writes start_date_local with a trailing "Z" although it is local time: take the date as written.
  const day = a.start_date_local.match(/^(\d{4}-\d{2}-\d{2})T/)?.[1];
  if (!day || !Number.isFinite(Date.parse(a.start_date))) return null;
  const seconds = a.moving_time && a.moving_time > 0 ? a.moving_time : a.elapsed_time;
  const minutes = round1(seconds / 60);
  if (!(minutes > 0 && minutes <= 1440)) return null;
  const type = activityTypeFor(a.sport_type ?? a.type);
  const given = typeof a.calories === "number" && a.calories > 0;
  const met = given ? null : metFor(type, "moderate");
  const calories = given ? round1(a.calories!) : weightKg ? estimateActivityKcal(met!, weightKg, minutes) : 0;
  if (!(calories >= 0 && calories <= 5000)) return null;
  return {
    performed_on: day,
    started_at: a.start_date,
    type,
    name: a.name.trim().slice(0, 60) || null,
    duration_min: minutes,
    calories,
    calories_estimated: !given,
    met,
    source: "strava",
    external_id: `strava-${a.id}`,
  };
}

/**
 * Which summaries to add: not already imported (`known` external ids), not uploaded by this app (`uploaded` Strava ids
 * in workout_logs, so a gym session isn't counted twice), and storable.
 */
export function planImport(list: readonly StravaActivity[], ctx: { known: ReadonlySet<string>; uploaded: ReadonlySet<number>; weightKg: number | null }) {
  const seen = new Set(ctx.known);
  const rows: StravaActivityRow[] = [];
  const skipped = { duplicate: 0, ours: 0, invalid: 0 };
  for (const a of list) {
    if (ctx.uploaded.has(a.id)) {
      skipped.ours++;
      continue;
    }
    const id = `strava-${a.id}`;
    if (seen.has(id)) {
      skipped.duplicate++;
      continue;
    }
    const row = mapStravaActivity(a, ctx.weightKg);
    if (!row) {
      skipped.invalid++;
      continue;
    }
    seen.add(id);
    rows.push(row);
  }
  return { rows, skipped };
}
