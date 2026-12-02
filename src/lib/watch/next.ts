import { formatDistance, formatDuration, formatWeight, type Units } from "@/lib/units";
import { keepFieldsFor, TRACKING_FIELDS, type SetValues, type TrackingType } from "@/lib/workouts/tracking";
import { checkSetValues } from "@/lib/validation/workout";
import type { WatchExercise, WatchSet } from "./view";

/**
 * The next set for the Apple Watch Shortcuts ("What's next", "Log next set"): the first set not logged yet,
 * alternating within a superset, with the values to log (target, else last time, else the set before) and the
 * rest to start afterwards (none between exercises of a superset round). Same rules as the watch app.
 */
export interface NextSet {
  exerciseSlug: string;
  exerciseName: string;
  position: number;
  setNumber: number;
  setType: WatchSet["setType"];
  /** "W" for a warm-up, else the working-set number. */
  label: string;
  /** What gets logged; null when there's nothing to go on (first time, no target). */
  values: SetValues | null;
  trackingType: TrackingType;
  restSeconds: number;
  /** Two lines for the watch: "Bench Press · set 2 of 3" and "60 kg × 8". */
  message: string;
}

/** "60 kg × 8", "8 reps", "+10 kg × 6", "−20 kg × 6", "5 km · 25:00", "1:00". */
export function describeSet(v: SetValues, type: TrackingType, units: Units): string {
  const f = TRACKING_FIELDS[type];
  const parts: string[] = [];
  if (f.weight && v.weightKg !== null && !(f.weight !== "load" && v.weightKg === 0)) {
    parts.push(formatWeight(v.weightKg, units.weight, { sign: f.weight === "added" ? "+" : f.weight === "assist" ? "-" : undefined }));
  }
  if (f.reps && v.reps !== null) parts.push(parts.length ? `× ${v.reps}` : `${v.reps} reps`);
  if (f.distance && v.distanceM !== null) parts.push(formatDistance(v.distanceM, units.distance, f.distance));
  if (f.duration && v.durationSeconds !== null) parts.push(formatDuration(v.durationSeconds));
  if (!parts.length) return "–";
  return f.reps ? parts.join(" ") : parts.join(" · ");
}

function valuesFor(ex: WatchExercise, s: WatchSet): SetValues | null {
  const before = ex.sets.filter((x) => x.setNumber < s.setNumber).reverse();
  const candidates = [s.target, s.setType !== "warmup" ? s.previous : null, before.find((x) => x.saved)?.saved ?? null, before.find((x) => x.target)?.target ?? null];
  for (const c of candidates) {
    if (!c) continue;
    const checked = checkSetValues(ex.trackingType, keepFieldsFor(ex.trackingType, c));
    if (checked.ok) return checked.values;
  }
  return null;
}

const pendingIn = (ex: WatchExercise) => ex.sets.find((s) => !s.saved);
const loggedCount = (ex: WatchExercise) => ex.sets.filter((s) => s.saved).length;

export function nextSet(exercises: readonly WatchExercise[], units: Units): NextSet | null {
  const list = [...exercises].sort((a, b) => a.position - b.position);
  for (const ex of list) {
    if (!pendingIn(ex)) continue;
    const group = ex.supersetGroup === null ? [ex] : list.filter((e) => e.supersetGroup === ex.supersetGroup);
    // Superset: the member that's furthest behind goes next (ties in order), so exercises alternate.
    const open = group.filter((e) => pendingIn(e));
    const pick = open.reduce((best, e) => (loggedCount(e) < loggedCount(best) ? e : best), open[0]);
    const s = pendingIn(pick)!;
    const working = pick.sets.filter((x) => x.setType !== "warmup");
    const label = s.setType === "warmup" ? "W" : String(working.filter((x) => x.setNumber <= s.setNumber).length);
    const values = valuesFor(pick, s);
    // Rest only after the last exercise of a superset round.
    const othersLater = group.length > 1 && group.some((e) => e.position > pick.position && pendingIn(e));
    const head = `${pick.name} · ${s.setType === "warmup" ? "warm-up" : `set ${label} of ${working.length}`}`;
    return {
      exerciseSlug: pick.slug,
      exerciseName: pick.name,
      position: pick.position,
      setNumber: s.setNumber,
      setType: s.setType,
      label,
      values,
      trackingType: pick.trackingType,
      restSeconds: othersLater ? 0 : pick.restSeconds,
      message: `${head}\n${values ? describeSet(values, pick.trackingType, units) : "No target yet: log this set on your phone."}`,
    };
  }
  return null;
}
