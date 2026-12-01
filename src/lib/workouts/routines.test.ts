import { describe, expect, it } from "vitest";
import { EXERCISES_BY_SLUG } from "@/lib/training/library";
import type { PastSession } from "@/lib/training/overload";
import {
  applyWorkoutToRoutine,
  cleanRoutineSets,
  describeDiff,
  diffRoutine,
  emptyRoutineSet,
  normalizeSupersets,
  parseRoutineSets,
  performedExercises,
  planSessionToRoutine,
  routineCounts,
  routineToWorkout,
  toSaveRoutinePayload,
  workoutToRoutine,
  type PerformedExercise,
  type RoutineExercise,
} from "./routines";
import type { ExerciseInfo } from "./start";

const info = (slug: string): ExerciseInfo | null => EXERCISES_BY_SLUG.get(slug) ?? null;
const BENCH = "barbell-bench-press";
const SQUAT = "barbell-back-squat";
const PLANK = "plank";
const RUN = "treadmill-run";

const set = (o: Partial<ReturnType<typeof emptyRoutineSet>> = {}) => ({ ...emptyRoutineSet(o.type ?? "normal"), ...o });
const ex = (slug: string, sets = [set({ repMin: 8, repMax: 12 }), set({ repMin: 8, repMax: 12 })], o: Partial<RoutineExercise> = {}): RoutineExercise => ({
  exerciseSlug: slug,
  supersetGroup: null,
  restSeconds: 120,
  notes: null,
  sets,
  ...o,
});
const past = (weightKg: number, reps: number[]): PastSession[] => [
  { date: "2027-01-20", isDeload: false, sets: reps.map((r) => ({ weightKg, reps: r, rpe: null, targetReps: null })) },
];
const noHistory = new Map<string, PastSession[]>();
const noPrefs = new Map();

describe("parseRoutineSets / cleanRoutineSets", () => {
  it("drops malformed sets and fills missing fields with null", () => {
    expect(parseRoutineSets([{ type: "warmup" }, { type: "bogus" }, "x", { reps: 8, weightKg: 60 }])).toEqual([
      set({ type: "warmup" }),
      set({ reps: 8, weightKg: 60 }),
    ]);
    expect(parseRoutineSets(null)).toEqual([]);
  });
  it("keeps only what the tracking type uses", () => {
    expect(cleanRoutineSets("duration", [{ type: "normal", weightKg: 20, reps: 5, repMin: 8, repMax: 12, durationSeconds: 60 }])).toEqual([set({ durationSeconds: 60 })]);
    expect(cleanRoutineSets("weight_reps", [{ type: "drop", weightKg: 50, distanceM: 100, repMin: 12, repMax: 8 }])).toEqual([set({ type: "drop", weightKg: 50, repMin: 8, repMax: 8 })]);
  });
});

describe("normalizeSupersets / counts", () => {
  it("renumbers groups in order and drops groups of one", () => {
    expect(normalizeSupersets([4, 4, null, 2, 7, 7, 2])).toEqual([1, 1, null, 2, 3, 3, 2]);
    expect(normalizeSupersets([3, null])).toEqual([null, null]);
  });
  it("counts exercises and sets", () => {
    expect(routineCounts([ex(BENCH), ex(SQUAT, [set()])])).toEqual({ exercises: 2, sets: 3 });
  });
});

describe("routineToWorkout", () => {
  it("first time with no values: no weight target, reps at the top of the routine's range; warm-ups keep their type", () => {
    const [row] = routineToWorkout({ exercises: [ex(BENCH, [set({ type: "warmup" }), set({ repMin: 6, repMax: 10 }), set({ repMin: 6, repMax: 10 })])], history: noHistory, prefs: noPrefs, info });
    expect(row).toMatchObject({ exercise_slug: BENCH, target_sets: 3, rep_min: 6, rep_max: 10, rest_seconds: 120, target_reason: "first_time" });
    expect(row.targets).toEqual([
      { setNumber: 1, setType: "warmup", weightKg: null, reps: null },
      { setNumber: 2, setType: "normal", weightKg: null, reps: 10 },
      { setNumber: 3, setType: "normal", weightKg: null, reps: 10 },
    ]);
  });

  it("with history and no values: progressive overload from last time (+1 rep)", () => {
    const [row] = routineToWorkout({ exercises: [ex(BENCH)], history: new Map([[BENCH, past(60, [9, 8])]]), prefs: noPrefs, info });
    expect(row.target_reason).toBe("add_reps");
    expect(row.targets.map((t) => [t.weightKg, t.reps])).toEqual([[60, 10], [60, 9]]);
  });

  it("routine values win; missing reps come from progression", () => {
    const sets = [set({ weightKg: 70, reps: 5 }), set({ weightKg: 65, repMin: 8, repMax: 12 })];
    const [row] = routineToWorkout({ exercises: [ex(BENCH, sets)], history: new Map([[BENCH, past(60, [9, 8])]]), prefs: noPrefs, info });
    expect(row.targets.map((t) => [t.weightKg, t.reps])).toEqual([[70, 5], [65, 9]]);
    expect(row.target_reason).toBe("routine");
    expect(row.target_note).toBe("Targets from your routine.");
  });

  it("mixed explicit and automatic sets keep the progression note", () => {
    const sets = [set({ weightKg: 70, reps: 5 }), set({ repMin: 8, repMax: 12 })];
    const [row] = routineToWorkout({ exercises: [ex(BENCH, sets)], history: new Map([[BENCH, past(60, [9, 8])]]), prefs: noPrefs, info });
    expect(row.target_reason).toBe("add_reps");
    expect(row.target_note).toMatch(/Sets with values in your routine use those\.$/);
  });

  it("uses the routine's rest (not the remembered one), supersets, notes and per-type targets", () => {
    const rows = routineToWorkout({
      exercises: [
        ex(BENCH, undefined, { supersetGroup: 5, restSeconds: 0, notes: "Pause at the chest" }),
        ex(SQUAT, undefined, { supersetGroup: 5, restSeconds: 90 }),
        ex(PLANK, [set({ durationSeconds: 45 })], { supersetGroup: 9 }),
        ex(RUN, [set({ distanceM: 5000 })]),
      ],
      history: noHistory,
      prefs: new Map([[BENCH, { restSeconds: 200, incrementKg: null }]]),
      info,
    });
    expect(rows.map((r) => [r.rest_seconds, r.superset_group, r.notes])).toEqual([
      [0, 1, "Pause at the chest"],
      [90, 1, null],
      [120, null, null],
      [120, null, null],
    ]);
    expect(rows[2].targets).toEqual([{ setNumber: 1, setType: "normal", weightKg: null, reps: null, durationSeconds: 45 }]);
    expect(rows[3].targets).toEqual([{ setNumber: 1, setType: "normal", weightKg: null, reps: null, durationSeconds: null, distanceM: 5000 }]);
  });
});

const performed = (slug: string, types: ("normal" | "warmup" | "drop" | "failure")[], o: Partial<PerformedExercise> = {}): PerformedExercise => ({
  exerciseSlug: slug,
  supersetGroup: null,
  restSeconds: 120,
  notes: null,
  repMin: 8,
  repMax: 12,
  sets: types.map((t, i) => ({ setNumber: i + 1, setType: t, weightKg: 60 + i, reps: 10, durationSeconds: null, distanceM: null })),
  ...o,
});

describe("performedExercises", () => {
  it("keeps exercises with logged sets, in workout order, plus logged exercises without a row", () => {
    const out = performedExercises({
      rows: [
        { position: 2, exercise_slug: SQUAT, superset_group: 3, rest_seconds: 150, notes: null, rep_min: 5, rep_max: 8 },
        { position: 1, exercise_slug: BENCH, superset_group: null, rest_seconds: 90, notes: "x", rep_min: 8, rep_max: 12 },
        { position: 3, exercise_slug: PLANK, superset_group: 3, rest_seconds: 60, notes: null, rep_min: null, rep_max: null },
      ],
      sets: [
        { exercise_slug: SQUAT, set_number: 2, set_type: "normal", weight_kg: 100, reps: 5, duration_seconds: null, distance_m: null },
        { exercise_slug: SQUAT, set_number: 1, set_type: "warmup", weight_kg: 60, reps: 5, duration_seconds: null, distance_m: null },
        { exercise_slug: BENCH, set_number: 1, set_type: "normal", weight_kg: 60, reps: 8, duration_seconds: null, distance_m: null },
        { exercise_slug: "dumbbell-curl", set_number: 1, set_type: "normal", weight_kg: 10, reps: 12, duration_seconds: null, distance_m: null },
      ],
    });
    expect(out.map((e) => e.exerciseSlug)).toEqual([BENCH, SQUAT, "dumbbell-curl"]);
    expect(out[1].sets.map((s) => s.setType)).toEqual(["warmup", "normal"]);
    // The plank had no sets, so the squat's superset partner is gone: no superset left.
    expect(out[1].supersetGroup).toBeNull();
  });
});

describe("diffRoutine", () => {
  const routine = [ex(BENCH), ex(SQUAT), ex(PLANK, [set({ durationSeconds: 60 })])];
  it("no change when the structure matches (values may differ)", () => {
    const d = diffRoutine(routine, [performed(BENCH, ["normal", "normal"]), performed(SQUAT, ["normal", "normal"]), performed(PLANK, ["normal"])]);
    expect(d.changed).toBe(false);
  });
  it("spots added, removed, reordered, set count, set type, rest and superset changes", () => {
    const d = diffRoutine(routine, [
      performed(SQUAT, ["warmup", "normal", "normal"], { supersetGroup: 1 }),
      performed(BENCH, ["normal", "drop"], { restSeconds: 90, supersetGroup: 1 }),
      performed("dumbbell-curl", ["normal"]),
    ]);
    expect(d).toEqual({
      changed: true,
      added: ["dumbbell-curl"],
      removed: [PLANK],
      reordered: true,
      sets: [{ slug: SQUAT, before: 2, after: 3 }],
      setTypes: [BENCH],
      rest: [{ slug: BENCH, before: 120, after: 90 }],
      supersets: true,
    });
    expect(describeDiff(d, (s) => info(s)?.name ?? s)).toEqual([
      "Added Dumbbell Curl",
      "Removed Plank",
      "Changed the exercise order",
      "Barbell Back Squat: 2 → 3 sets",
      "Barbell Bench Press: changed set types",
      "Barbell Bench Press: rest 2 min → 1:30",
      "Changed supersets",
    ]);
  });
});

describe("workout → routine", () => {
  it("Save as routine keeps structure and rep ranges; values only when asked", () => {
    const p = [performed(BENCH, ["warmup", "normal"]), performed(PLANK, ["normal"], { repMin: null, repMax: null, sets: [{ setNumber: 1, setType: "normal", weightKg: null, reps: null, durationSeconds: 75, distanceM: null }] })];
    expect(workoutToRoutine(p, info, { keepValues: false })).toEqual([
      ex(BENCH, [set({ type: "warmup" }), set({ repMin: 8, repMax: 12 })]),
      ex(PLANK, [set()]),
    ]);
    const kept = workoutToRoutine(p, info, { keepValues: true });
    expect(kept[0].sets[1]).toEqual(set({ weightKg: 61, reps: 10, repMin: 8, repMax: 12 }));
    expect(kept[1].sets[0]).toEqual(set({ durationSeconds: 75 }));
  });

  it("Update routine: new structure; sets that had values take the logged values, others stay automatic", () => {
    const routine = [ex(BENCH, [set({ weightKg: 50, reps: 10, repMin: 8, repMax: 12 }), set({ repMin: 8, repMax: 12 })], { notes: "Keep" })];
    const out = applyWorkoutToRoutine(routine, [performed(BENCH, ["normal", "normal", "drop"], { restSeconds: 60 }), performed(SQUAT, ["warmup", "normal"], { repMin: 5, repMax: 8 })], info);
    expect(out).toEqual([
      ex(BENCH, [set({ weightKg: 60, reps: 10, repMin: 8, repMax: 12 }), set({ repMin: 8, repMax: 12 }), set({ type: "drop", repMin: 8, repMax: 12 })], { restSeconds: 60, notes: "Keep" }),
      ex(SQUAT, [set({ type: "warmup" }), set({ repMin: 5, repMax: 8 })]),
    ]);
  });
});

describe("planSessionToRoutine / payload", () => {
  it("turns a plan session into normal sets with its rep range", () => {
    const r = planSessionToRoutine([
      { exercise_slug: SQUAT, position: 2, sets: 3, rep_min: 5, rep_max: 8, rest_seconds: 180 },
      { exercise_slug: BENCH, position: 1, sets: 2, rep_min: 8, rep_max: 12, rest_seconds: 120 },
    ]);
    expect(r.map((e) => [e.exerciseSlug, e.sets.length, e.restSeconds])).toEqual([[BENCH, 2, 120], [SQUAT, 3, 180]]);
    expect(r[1].sets[0]).toEqual(set({ repMin: 5, repMax: 8 }));
  });
  it("payload is snake_case without null values and with tidy supersets", () => {
    expect(toSaveRoutinePayload([ex(BENCH, [set({ weightKg: 60 })], { supersetGroup: 4 }), ex(SQUAT, [set({ type: "warmup" })], { supersetGroup: 4 })])).toEqual([
      { exercise_slug: BENCH, superset_group: 1, rest_seconds: 120, notes: "", sets: [{ type: "normal", weightKg: 60 }] },
      { exercise_slug: SQUAT, superset_group: 1, rest_seconds: 120, notes: "", sets: [{ type: "warmup" }] },
    ]);
  });
});
