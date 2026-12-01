import { appleWorkoutName, mapAppleWorkoutType } from "./appleTypes";
import { stableId } from "./aggregate";
import { metFor, type ActivityType } from "./met";
import { dateInZone } from "@/lib/time/zone";

/** One Apple Watch / Health workout as the "FitPlan Sync" Shortcut sends it (already validated by zod). */
export interface ShortcutWorkout {
  type: string;
  start: string;
  minutes: number;
  kcal: number | null;
}

export interface SyncedWorkoutRow {
  externalId: string;
  performedOn: string;
  startedAt: string;
  type: ActivityType;
  name: string;
  durationMin: number;
  /** Apple's own number when the Shortcut sends one; otherwise the database estimates it from `met`. */
  calories: number | null;
  met: number;
}

/** "Traditional Strength Training", "traditional strength training", "HKWorkoutActivityTypeRunning" → Apple's identifier. */
export function appleTypeKey(raw: string): string {
  const stripped = raw.trim().replace(/^HKWorkoutActivityType/, "");
  if (/^[A-Z][A-Za-z]*$/.test(stripped)) return stripped;
  return stripped
    .split(/[^A-Za-z]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase())
    .join("");
}

/** Shortcuts' "Format Date → ISO 8601" output, or anything else Date can read unambiguously. */
export function parseStart(raw: string): Date | null {
  const t = raw.trim();
  if (!/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(t)) return null;
  const d = new Date(t.replace(" ", "T"));
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Turns the Shortcut's workouts into activity rows: mapped to the app's activity types, dated in the user's
 * time zone, with a stable id so running the Shortcut again never adds the same workout twice.
 * Workouts whose start can't be read are skipped (returned in `skipped`).
 */
export function normalizeShortcutWorkouts(
  workouts: readonly ShortcutWorkout[],
  timeZone: string | undefined,
): { rows: SyncedWorkoutRow[]; skipped: number } {
  const rows = new Map<string, SyncedWorkoutRow>();
  let skipped = 0;
  for (const w of workouts) {
    const start = parseStart(w.start);
    if (!start) {
      skipped++;
      continue;
    }
    const key = appleTypeKey(w.type);
    const type = mapAppleWorkoutType(key);
    const startedAt = new Date(Math.floor(start.getTime() / 60000) * 60000).toISOString();
    const externalId = stableId(`shortcut|${startedAt}|${key}`);
    rows.set(externalId, {
      externalId,
      performedOn: dateInZone(start, timeZone),
      startedAt,
      type,
      name: appleWorkoutName(key),
      durationMin: Math.round(w.minutes * 10) / 10,
      calories: w.kcal === null ? null : Math.round(w.kcal * 10) / 10,
      met: metFor(type, "moderate"),
    });
  }
  return { rows: [...rows.values()], skipped };
}
