import type { PastSession, SetTarget } from "@/lib/training/overload";
import type { ProgressionRule } from "@/lib/training/progression";
import type { Units } from "@/lib/units";
import { routineSetSchema } from "@/lib/validation/routines";
import type { SetType } from "./records";
import { adHocPlanned, workoutExerciseRows, type ExerciseInfo, type ExercisePrefs } from "./start";
import { keepFieldsFor, TRACKING_FIELDS, type SetValues, type TrackingType } from "./tracking";

/**
 * Routines: the user's saved workout templates. Pure conversions between a routine and a workout:
 *  - routine → workout (when a routine is started): sets with values in the routine use them as the
 *    target; sets without values get the progressive-overload target from history (which builds on
 *    last time's numbers, Hevy's "previous" column); the first time there is no target.
 *  - workout → routine ("Save as routine", "Update routine"), and the diff that decides whether to offer
 *    "Update routine" after a routine-based workout.
 */

export interface RoutineSet {
  type: SetType;
  weightKg: number | null;
  reps: number | null;
  repMin: number | null;
  repMax: number | null;
  durationSeconds: number | null;
  distanceM: number | null;
}

export interface RoutineExercise {
  exerciseSlug: string;
  supersetGroup: number | null;
  restSeconds: number;
  notes: string | null;
  sets: RoutineSet[];
}

/** A target as stored on a workout exercise; routine-based workouts also carry each set's type. */
export type TypedTarget = SetTarget & { setType?: SetType };

export const emptyRoutineSet = (type: SetType = "normal"): RoutineSet => ({
  type,
  weightKg: null,
  reps: null,
  repMin: null,
  repMax: null,
  durationSeconds: null,
  distanceM: null,
});

/** jsonb sets from the database → typed sets (malformed entries are dropped). */
export function parseRoutineSets(raw: unknown): RoutineSet[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((s) => {
    const p = routineSetSchema.safeParse(s);
    if (!p.success) return [];
    const v = p.data;
    return [{ ...emptyRoutineSet(v.type), weightKg: v.weightKg ?? null, reps: v.reps ?? null, repMin: v.repMin ?? null, repMax: v.repMax ?? null, durationSeconds: v.durationSeconds ?? null, distanceM: v.distanceM ?? null }];
  });
}

/** Whether a routine set carries any target value (else its target comes from progression). */
export const hasTargetValues = (s: Pick<RoutineSet, "weightKg" | "reps" | "durationSeconds" | "distanceM">) =>
  s.weightKg !== null || s.reps !== null || s.durationSeconds !== null || s.distanceM !== null;

/**
 * Keeps only what the exercise's tracking type uses (values and rep range), so a routine never stores
 * a weight for a plank or a rep range for a run. Applied on the server before saving.
 */
export function cleanRoutineSets(type: TrackingType, sets: readonly Partial<RoutineSet>[]): RoutineSet[] {
  const reps = TRACKING_FIELDS[type].reps;
  return sets.map((s) => {
    const v = keepFieldsFor(type, s);
    const repMin = reps ? (s.repMin ?? null) : null;
    const repMax = reps ? (s.repMax ?? null) : null;
    return { type: s.type ?? "normal", ...v, repMin: repMin !== null && repMax !== null && repMin > repMax ? repMax : repMin, repMax };
  });
}

/** Superset groups renumbered 1, 2, 3… in order of appearance; a group with a single exercise is dropped. */
export function normalizeSupersets(groups: readonly (number | null)[]): (number | null)[] {
  const counts = new Map<number, number>();
  for (const g of groups) if (g !== null) counts.set(g, (counts.get(g) ?? 0) + 1);
  const renumber = new Map<number, number>();
  return groups.map((g) => {
    if (g === null || (counts.get(g) ?? 0) < 2) return null;
    if (!renumber.has(g)) renumber.set(g, renumber.size + 1);
    return renumber.get(g)!;
  });
}

export function routineCounts(exercises: readonly { sets: readonly unknown[] }[]): { exercises: number; sets: number } {
  return { exercises: exercises.length, sets: exercises.reduce((n, e) => n + e.sets.length, 0) };
}

/** The rep range for an exercise: the first working set that has one, else the usual defaults. */
function repRange(ex: RoutineExercise, info: ExerciseInfo | null): { min: number; max: number } {
  const ranged = ex.sets.find((s) => s.type !== "warmup" && s.repMin !== null && s.repMax !== null);
  if (ranged) return { min: ranged.repMin!, max: ranged.repMax! };
  const fixed = ex.sets.find((s) => s.type !== "warmup" && s.reps !== null && s.reps > 0);
  if (fixed) return { min: Math.min(50, fixed.reps!), max: Math.min(50, fixed.reps!) };
  const d = adHocPlanned(ex.exerciseSlug, 1, info);
  return { min: d.rep_min, max: d.rep_max };
}

const defined = (v: SetValues): Partial<SetValues> =>
  Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null)) as Partial<SetValues>;

export interface RoutineWorkoutRow {
  position: number;
  exercise_slug: string;
  target_sets: number;
  rep_min: number;
  rep_max: number;
  rest_seconds: number;
  superset_group: number | null;
  notes: string | null;
  targets: TypedTarget[];
  target_reason: string;
  target_note: string;
}

/**
 * The exercise list for a workout started from a routine. Rest, supersets, notes and set types come
 * from the routine. Each working set's target: the routine's values where it has them, merged over the
 * progressive-overload target (so a routine weight with an empty reps box still gets a rep target).
 */
export function routineToWorkout(input: {
  exercises: readonly RoutineExercise[];
  history: ReadonlyMap<string, readonly PastSession[]>;
  prefs: ReadonlyMap<string, ExercisePrefs>;
  info: (slug: string) => ExerciseInfo | null;
  units?: Units;
  rule?: ProgressionRule | null;
}): RoutineWorkoutRow[] {
  const groups = normalizeSupersets(input.exercises.map((e) => e.supersetGroup));
  return input.exercises.map((ex, i) => {
    const info = input.info(ex.exerciseSlug);
    const type = info?.trackingType ?? "weight_reps";
    const working = ex.sets.filter((s) => s.type !== "warmup");
    const range = repRange(ex, info);
    const [planned] = workoutExerciseRows({
      planned: [{ exercise_slug: ex.exerciseSlug, position: i + 1, sets: Math.max(1, working.length), rep_min: range.min, rep_max: range.max, rest_seconds: ex.restSeconds }],
      history: input.history,
      rule: input.rule ?? null,
      isDeload: false,
      prefs: input.prefs,
      info: input.info,
      units: input.units,
    });

    let k = 0;
    let explicit = 0;
    const targets: TypedTarget[] = ex.sets.map((s, j) => {
      const own = keepFieldsFor(type, s);
      if (s.type === "warmup") return { setNumber: j + 1, setType: "warmup", ...targetShape(type, own) };
      const plan = planned.targets[k++];
      if (hasTargetValues(own)) explicit++;
      const merged = { ...targetShape(type, keepFieldsFor(type, plan ?? {})), ...defined(own) };
      return { setNumber: j + 1, setType: s.type, ...merged };
    });

    const allExplicit = working.length > 0 && explicit === working.length;
    return {
      position: i + 1,
      exercise_slug: ex.exerciseSlug,
      target_sets: ex.sets.length,
      rep_min: range.min,
      rep_max: range.max,
      rest_seconds: ex.restSeconds,
      superset_group: groups[i],
      notes: ex.notes,
      targets,
      target_reason: allExplicit ? "routine" : planned.target_reason,
      target_note: allExplicit
        ? "Targets from your routine."
        : explicit > 0
          ? `${planned.target_note} Sets with values in your routine use those.`.slice(0, 300)
          : planned.target_note,
    };
  });
}

/** A target with the fields this type uses (weight and reps always present, as the logger expects). */
function targetShape(type: TrackingType, v: SetValues): Omit<SetTarget, "setNumber"> {
  const f = TRACKING_FIELDS[type];
  const out: Omit<SetTarget, "setNumber"> = { weightKg: v.weightKg, reps: v.reps };
  if (f.duration) out.durationSeconds = v.durationSeconds;
  if (f.distance) out.distanceM = v.distanceM;
  return out;
}

// ---------------------------------------------------------------------------------------------
// Workout → routine
// ---------------------------------------------------------------------------------------------

export interface PerformedSet extends SetValues {
  setNumber: number;
  setType: SetType;
}

/** What was actually done in a workout: exercises with at least one logged set, in workout order. */
export interface PerformedExercise {
  exerciseSlug: string;
  supersetGroup: number | null;
  restSeconds: number;
  notes: string | null;
  repMin: number | null;
  repMax: number | null;
  sets: PerformedSet[];
}

export function performedExercises(input: {
  rows: readonly { position: number; exercise_slug: string; superset_group: number | null; rest_seconds: number; notes: string | null; rep_min: number | null; rep_max: number | null }[];
  sets: readonly { exercise_slug: string; set_number: number; set_type: SetType; weight_kg: number | null; reps: number | null; duration_seconds: number | null; distance_m: number | null }[];
}): PerformedExercise[] {
  const setsOf = (slug: string): PerformedSet[] =>
    input.sets
      .filter((s) => s.exercise_slug === slug)
      .sort((a, b) => a.set_number - b.set_number)
      .map((s) => ({ setNumber: s.set_number, setType: s.set_type, weightKg: s.weight_kg, reps: s.reps, durationSeconds: s.duration_seconds, distanceM: s.distance_m }));
  const rows = [...input.rows].sort((a, b) => a.position - b.position);
  const listed = new Set(rows.map((r) => r.exercise_slug));
  const out: PerformedExercise[] = rows.map((r) => ({
    exerciseSlug: r.exercise_slug,
    supersetGroup: r.superset_group,
    restSeconds: r.rest_seconds,
    notes: r.notes,
    repMin: r.rep_min,
    repMax: r.rep_max,
    sets: setsOf(r.exercise_slug),
  }));
  for (const slug of [...new Set(input.sets.map((s) => s.exercise_slug))].filter((s) => !listed.has(s))) {
    out.push({ exerciseSlug: slug, supersetGroup: null, restSeconds: 90, notes: null, repMin: null, repMax: null, sets: setsOf(slug) });
  }
  const kept = out.filter((e) => e.sets.length > 0);
  const groups = normalizeSupersets(kept.map((e) => e.supersetGroup));
  return kept.map((e, i) => ({ ...e, supersetGroup: groups[i] }));
}

/** "Save as routine": the workout's exercises and sets; values kept only when asked (else progression decides). */
export function workoutToRoutine(performed: readonly PerformedExercise[], info: (slug: string) => ExerciseInfo | null, opts: { keepValues: boolean }): RoutineExercise[] {
  return performed.map((e) => {
    const type = info(e.exerciseSlug)?.trackingType ?? "weight_reps";
    const usesReps = TRACKING_FIELDS[type].reps;
    return {
      exerciseSlug: e.exerciseSlug,
      supersetGroup: e.supersetGroup,
      restSeconds: e.restSeconds,
      notes: e.notes,
      sets: e.sets.map((s) => ({
        ...emptyRoutineSet(s.setType),
        ...(opts.keepValues ? keepFieldsFor(type, s) : {}),
        repMin: usesReps && s.setType !== "warmup" ? e.repMin : null,
        repMax: usesReps && s.setType !== "warmup" ? e.repMax : null,
      })),
    };
  });
}

/**
 * "Update routine": the routine takes the workout's exercises, order, set count and types, rest and
 * supersets. A set that had values in the routine takes the values just logged (Hevy behaviour); a set
 * without values stays without, so its target keeps following progression. Rep ranges are kept.
 */
export function applyWorkoutToRoutine(routine: readonly RoutineExercise[], performed: readonly PerformedExercise[], info: (slug: string) => ExerciseInfo | null): RoutineExercise[] {
  const bySlug = new Map(routine.map((r) => [r.exerciseSlug, r]));
  return performed.map((e) => {
    const type = info(e.exerciseSlug)?.trackingType ?? "weight_reps";
    const usesReps = TRACKING_FIELDS[type].reps;
    const before = bySlug.get(e.exerciseSlug);
    const lastWorking = before?.sets.filter((s) => s.type !== "warmup").at(-1);
    return {
      exerciseSlug: e.exerciseSlug,
      supersetGroup: e.supersetGroup,
      restSeconds: e.restSeconds,
      notes: e.notes ?? before?.notes ?? null,
      sets: e.sets.map((s, j) => {
        const old = before?.sets[j];
        const candidates = [old && old.type !== "warmup" ? old : null, lastWorking, { repMin: e.repMin, repMax: e.repMax }];
        const range = s.setType === "warmup" || !usesReps ? null : candidates.find((c) => c && c.repMin !== null && c.repMax !== null);
        return {
          ...emptyRoutineSet(s.setType),
          ...(old && hasTargetValues(old) ? keepFieldsFor(type, s) : {}),
          repMin: range?.repMin ?? null,
          repMax: range?.repMax ?? null,
        };
      }),
    };
  });
}

// ---------------------------------------------------------------------------------------------
// Diff: did the workout change the routine's structure?
// ---------------------------------------------------------------------------------------------

export interface RoutineDiff {
  changed: boolean;
  added: string[];
  removed: string[];
  reordered: boolean;
  sets: { slug: string; before: number; after: number }[];
  setTypes: string[];
  rest: { slug: string; before: number; after: number }[];
  supersets: boolean;
}

const pairing = (list: readonly { exerciseSlug: string; supersetGroup: number | null }[]) => {
  const groups = normalizeSupersets(list.map((e) => e.supersetGroup));
  return list.map((e, i) => (groups[i] === null ? "" : list.filter((_, j) => groups[j] === groups[i]).map((x) => x.exerciseSlug).sort().join("+"))).filter(Boolean).sort().join("|");
};

/**
 * Compares the routine with what was done. Values (weights, reps) are not compared: only the structure
 * that "Update routine" would change: exercises, order, number and types of sets, rest and supersets.
 */
export function diffRoutine(routine: readonly RoutineExercise[], performed: readonly PerformedExercise[]): RoutineDiff {
  const before = routine.map((r) => r.exerciseSlug);
  const after = performed.map((p) => p.exerciseSlug);
  const added = after.filter((s) => !before.includes(s));
  const removed = before.filter((s) => !after.includes(s));
  const common = after.filter((s) => before.includes(s));
  const reordered = common.join(",") !== before.filter((s) => after.includes(s)).join(",");
  const sets: RoutineDiff["sets"] = [];
  const setTypes: string[] = [];
  const rest: RoutineDiff["rest"] = [];
  for (const slug of common) {
    const r = routine.find((x) => x.exerciseSlug === slug)!;
    const p = performed.find((x) => x.exerciseSlug === slug)!;
    if (r.sets.length !== p.sets.length) sets.push({ slug, before: r.sets.length, after: p.sets.length });
    else if (r.sets.some((s, i) => s.type !== p.sets[i].setType)) setTypes.push(slug);
    if (r.restSeconds !== p.restSeconds) rest.push({ slug, before: r.restSeconds, after: p.restSeconds });
  }
  const supersets = pairing(routine) !== pairing(performed);
  const changed = added.length > 0 || removed.length > 0 || reordered || sets.length > 0 || setTypes.length > 0 || rest.length > 0 || supersets;
  return { changed, added, removed, reordered, sets, setTypes, rest, supersets };
}

/** Plain-language lines for the "Update routine?" prompt. */
export function describeDiff(diff: RoutineDiff, name: (slug: string) => string): string[] {
  const lines: string[] = [];
  for (const s of diff.added) lines.push(`Added ${name(s)}`);
  for (const s of diff.removed) lines.push(`Removed ${name(s)}`);
  if (diff.reordered) lines.push("Changed the exercise order");
  for (const s of diff.sets) lines.push(`${name(s.slug)}: ${s.before} → ${s.after} ${s.after === 1 ? "set" : "sets"}`);
  for (const s of diff.setTypes) lines.push(`${name(s)}: changed set types`);
  for (const r of diff.rest) lines.push(`${name(r.slug)}: rest ${fmtRest(r.before)} → ${fmtRest(r.after)}`);
  if (diff.supersets) lines.push("Changed supersets");
  return lines;
}

const fmtRest = (s: number) => (s === 0 ? "off" : s % 60 === 0 ? `${s / 60} min` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`);

/** A program session (the generated plan) as a routine: n normal sets with the session's rep range. */
export function planSessionToRoutine(exercises: readonly { exercise_slug: string; position: number; sets: number; rep_min: number; rep_max: number; rest_seconds: number }[]): RoutineExercise[] {
  return [...exercises]
    .sort((a, b) => a.position - b.position)
    .slice(0, 30)
    .map((e) => ({
      exerciseSlug: e.exercise_slug,
      supersetGroup: null,
      restSeconds: Math.min(600, Math.max(0, e.rest_seconds)),
      notes: null,
      sets: Array.from({ length: Math.min(20, Math.max(1, e.sets)) }, () => ({ ...emptyRoutineSet("normal"), repMin: e.rep_min, repMax: e.rep_max })),
    }));
}

/** The jsonb list save_routine() takes (snake_case, sets without nulls to keep rows small). */
export function toSaveRoutinePayload(exercises: readonly RoutineExercise[]) {
  const groups = normalizeSupersets(exercises.map((e) => e.supersetGroup));
  return exercises.map((e, i) => ({
    exercise_slug: e.exerciseSlug,
    superset_group: groups[i],
    rest_seconds: e.restSeconds,
    notes: e.notes ?? "",
    sets: e.sets.map((s) => Object.fromEntries(Object.entries(s).filter(([k, v]) => k === "type" || v !== null))),
  }));
}
