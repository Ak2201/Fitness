import type { OverloadReason, PastSession } from "@/lib/training/overload";
import type { ExerciseBests, SetType } from "./records";
import type { TypedTarget } from "./routines";
import type { ExerciseInfo } from "./start";
import { isPerformed, setVolumeKg, type SetValues, type TrackingType } from "./tracking";

export interface WorkoutExerciseView {
  id: string;
  position: number;
  exercise_slug: string;
  target_sets: number;
  rep_min: number | null;
  rep_max: number | null;
  rest_seconds: number;
  superset_group: number | null;
  notes: string | null;
  targets: unknown;
  target_reason: string | null;
  target_note: string | null;
  /** Rest after warm-up sets in this workout; null = the normal rest. */
  warmup_rest_seconds?: number | null;
}

export interface SavedSet {
  id: string;
  exercise_slug: string;
  set_number: number;
  weight_kg: number | null;
  reps: number | null;
  duration_seconds: number | null;
  distance_m: number | null;
  rpe: number | null;
  set_type: SetType;
}

export interface LoggerExercise {
  /** workout_exercises id; null for sets logged without a row (older workouts). */
  id: string | null;
  slug: string;
  name: string;
  equipment: string;
  trackingType: TrackingType;
  /** Movement pattern (picks the demo drawing for custom exercises); absent when unknown. */
  pattern?: string | null;
  position: number;
  targetSets: number;
  repMin: number | null;
  repMax: number | null;
  restSeconds: number;
  /** Rest after warm-up sets; null/absent = the normal rest. */
  warmupRestSeconds?: number | null;
  supersetGroup: number | null;
  notes: string | null;
  /** The note pinned to this exercise (exercise_prefs.note): shows in every workout with it. */
  pinnedNote?: string | null;
  /** Targets per set number; routine-based workouts also say each set's type (e.g. warm-up). */
  targets: TypedTarget[];
  reason: TargetReason | null;
  explanation: string | null;
  /** Last session's working sets, by set index ("Previous" column). */
  previous: SetValues[];
  lastDate: string | null;
  bests: ExerciseBests | null;
  saved: SavedSet[];
}

/** Why a set has its target: a progression step, or "routine" when every target came from the user's routine. */
export type TargetReason = OverloadReason | "routine";
const REASONS: readonly TargetReason[] = ["first_time", "add_reps", "add_weight", "repeat_hard", "reset_after_stall", "deload", "add_time", "match_last", "routine"];
const SET_TYPES: readonly SetType[] = ["warmup", "normal", "drop", "failure"];

const numOrNull = (v: unknown): number | null | undefined => (v === null || v === undefined ? (v as null | undefined) : typeof v === "number" && Number.isFinite(v) ? v : undefined);

/** jsonb from the database → typed targets (anything malformed is dropped). */
export function parseTargets(raw: unknown): TypedTarget[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((t) => {
    if (!t || typeof t !== "object") return [];
    const o = t as Record<string, unknown>;
    if (typeof o.setNumber !== "number") return [];
    const weightKg = numOrNull(o.weightKg);
    const reps = numOrNull(o.reps);
    const durationSeconds = numOrNull(o.durationSeconds);
    const distanceM = numOrNull(o.distanceM);
    // A wrong type (e.g. a string) anywhere makes the target unusable.
    if ([weightKg, reps, durationSeconds, distanceM].some((v, i) => v === undefined && [o.weightKg, o.reps, o.durationSeconds, o.distanceM][i] !== undefined)) return [];
    if (reps === undefined && durationSeconds === undefined && distanceM === undefined) return [];
    const out: TypedTarget = { setNumber: o.setNumber, weightKg: weightKg ?? null, reps: reps ?? null };
    if (durationSeconds !== undefined) out.durationSeconds = durationSeconds;
    if (distanceM !== undefined) out.distanceM = distanceM;
    if (SET_TYPES.includes(o.setType as SetType)) out.setType = o.setType as SetType;
    return [out];
  });
}

/**
 * What the live logger shows for each exercise: the stored targets, last time's sets, previous bests,
 * and any sets already saved. Sets for exercises without a row (older workouts) are shown too.
 */
export function buildLoggerExercises(input: {
  rows: readonly WorkoutExerciseView[];
  saved: readonly SavedSet[];
  history: ReadonlyMap<string, readonly PastSession[]>;
  bests: ReadonlyMap<string, ExerciseBests>;
  info: (slug: string) => ExerciseInfo | null;
  /** The user's per-exercise prefs: pinned note, and the remembered warm-up rest when the workout has none of its own. */
  prefs?: ReadonlyMap<string, { note: string | null; warmupRestSeconds?: number | null }>;
}): LoggerExercise[] {
  const setsFor = (slug: string) => input.saved.filter((s) => s.exercise_slug === slug).sort((a, b) => a.set_number - b.set_number);
  const common = (slug: string) => {
    const last = input.history.get(slug)?.[0];
    const ex = input.info(slug);
    return {
      slug,
      name: ex?.name ?? slug,
      equipment: ex?.equipment ?? "machine",
      trackingType: ex?.trackingType ?? "weight_reps",
      pattern: ex?.pattern ?? null,
      previous:
        last?.sets.map((s) => ({ weightKg: s.weightKg, reps: s.reps, durationSeconds: s.durationSeconds ?? null, distanceM: s.distanceM ?? null })) ?? [],
      lastDate: last?.date ?? null,
      bests: input.bests.get(slug) ?? null,
      saved: setsFor(slug),
      ...(input.prefs ? { pinnedNote: input.prefs.get(slug)?.note ?? null } : {}),
    };
  };

  const out: LoggerExercise[] = [...input.rows]
    .sort((a, b) => a.position - b.position)
    .map((r) => ({
      ...common(r.exercise_slug),
      id: r.id,
      position: r.position,
      targetSets: r.target_sets,
      repMin: r.rep_min,
      repMax: r.rep_max,
      restSeconds: r.rest_seconds,
      ...(r.warmup_rest_seconds !== undefined || input.prefs
        ? { warmupRestSeconds: r.warmup_rest_seconds ?? input.prefs?.get(r.exercise_slug)?.warmupRestSeconds ?? null }
        : {}),
      supersetGroup: r.superset_group,
      notes: r.notes,
      targets: parseTargets(r.targets),
      reason: REASONS.includes(r.target_reason as TargetReason) ? (r.target_reason as TargetReason) : null,
      explanation: r.target_note,
    }));

  const listed = new Set(input.rows.map((r) => r.exercise_slug));
  const extra = [...new Set(input.saved.map((s) => s.exercise_slug))].filter((slug) => !listed.has(slug));
  for (const slug of extra) {
    const c = common(slug);
    out.push({
      ...c,
      id: null,
      position: out.length + 1,
      targetSets: c.saved.length,
      repMin: null,
      repMax: null,
      restSeconds: 90,
      supersetGroup: null,
      notes: null,
      targets: [],
      reason: null,
      explanation: null,
    });
  }
  return out;
}

export interface LiveStats {
  setsDone: number;
  volumeKg: number;
}

export interface StatSet extends Partial<SetValues> {
  setType: SetType;
  trackingType?: TrackingType;
}

/** Header numbers while training: completed working sets and total volume (weight × reps, kg). */
export function liveStats(sets: readonly StatSet[]): LiveStats {
  const working = sets.filter((s) => s.setType !== "warmup" && isPerformed(s.trackingType ?? "weight_reps", s));
  return { setsDone: working.length, volumeKg: Math.round(working.reduce((t, s) => t + setVolumeKg(s.trackingType ?? "weight_reps", s), 0)) };
}

/** "1:05:09" / "12:04" for the elapsed-time header. */
export function formatElapsed(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}
