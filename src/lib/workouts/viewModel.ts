import type { OverloadReason, PastSession, SetTarget } from "@/lib/training/overload";
import type { ExerciseBests, SetType } from "./records";
import type { ExerciseInfo } from "./start";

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
}

export interface SavedSet {
  id: string;
  exercise_slug: string;
  set_number: number;
  weight_kg: number;
  reps: number;
  rpe: number | null;
  set_type: SetType;
}

export interface LoggerExercise {
  /** workout_exercises id; null for sets logged without a row (older workouts). */
  id: string | null;
  slug: string;
  name: string;
  equipment: string;
  position: number;
  targetSets: number;
  repMin: number | null;
  repMax: number | null;
  restSeconds: number;
  supersetGroup: number | null;
  notes: string | null;
  targets: SetTarget[];
  reason: OverloadReason | null;
  explanation: string | null;
  /** Last session's working sets, by set index ("Previous" column). */
  previous: { weightKg: number; reps: number }[];
  lastDate: string | null;
  bests: ExerciseBests | null;
  saved: SavedSet[];
}

const REASONS: readonly OverloadReason[] = ["first_time", "add_reps", "add_weight", "repeat_hard", "reset_after_stall", "deload"];

/** jsonb from the database → typed targets (anything malformed is dropped). */
export function parseTargets(raw: unknown): SetTarget[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((t) => {
    if (!t || typeof t !== "object") return [];
    const { setNumber, weightKg, reps } = t as Record<string, unknown>;
    if (typeof setNumber !== "number" || typeof reps !== "number") return [];
    if (weightKg !== null && typeof weightKg !== "number") return [];
    return [{ setNumber, weightKg: weightKg as number | null, reps }];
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
}): LoggerExercise[] {
  const setsFor = (slug: string) => input.saved.filter((s) => s.exercise_slug === slug).sort((a, b) => a.set_number - b.set_number);
  const common = (slug: string) => {
    const last = input.history.get(slug)?.[0];
    const ex = input.info(slug);
    return {
      slug,
      name: ex?.name ?? slug,
      equipment: ex?.equipment ?? "machine",
      previous: last?.sets.map((s) => ({ weightKg: s.weightKg, reps: s.reps })) ?? [],
      lastDate: last?.date ?? null,
      bests: input.bests.get(slug) ?? null,
      saved: setsFor(slug),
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
      supersetGroup: r.superset_group,
      notes: r.notes,
      targets: parseTargets(r.targets),
      reason: REASONS.includes(r.target_reason as OverloadReason) ? (r.target_reason as OverloadReason) : null,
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

/** Header numbers while training: completed working sets and total volume (weight × reps). */
export function liveStats(sets: readonly { weightKg: number; reps: number; setType: SetType }[]): LiveStats {
  const working = sets.filter((s) => s.setType !== "warmup" && s.reps > 0);
  return { setsDone: working.length, volumeKg: Math.round(working.reduce((t, s) => t + s.weightKg * s.reps, 0)) };
}

/** "1:05:09" / "12:04" for the elapsed-time header. */
export function formatElapsed(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}
