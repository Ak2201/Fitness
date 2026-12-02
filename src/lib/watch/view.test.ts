import { describe, expect, it } from "vitest";
import type { LoggerExercise } from "@/lib/workouts/viewModel";
import { watchExercises } from "./view";

const base: LoggerExercise = {
  id: "e1",
  slug: "barbell-bench-press",
  name: "Bench Press",
  equipment: "barbell",
  trackingType: "weight_reps",
  position: 1,
  targetSets: 3,
  repMin: 6,
  repMax: 10,
  restSeconds: 120,
  supersetGroup: null,
  notes: null,
  targets: [
    { setNumber: 1, weightKg: 40, reps: 10, setType: "warmup" },
    { setNumber: 2, weightKg: 60, reps: 8 },
    { setNumber: 3, weightKg: 60, reps: 8 },
  ],
  reason: "add_reps",
  explanation: "Hit 8 on every set last time",
  previous: [
    { weightKg: 60, reps: 7, durationSeconds: null, distanceM: null },
    { weightKg: 60, reps: 6, durationSeconds: null, distanceM: null },
  ],
  lastDate: "2026-11-28",
  bests: null,
  saved: [{ id: "s2", exercise_slug: "barbell-bench-press", set_number: 2, weight_kg: 60, reps: 9, duration_seconds: null, distance_m: null, rpe: null, set_type: "normal" }],
};

describe("watchExercises", () => {
  it("lists every set with its type, target, the matching previous working set and what's saved", () => {
    const [ex] = watchExercises([base]);
    expect(ex).toMatchObject({ slug: "barbell-bench-press", name: "Bench Press", trackingType: "weight_reps", restSeconds: 120, repMin: 6, repMax: 10, note: "Hit 8 on every set last time" });
    expect(ex.sets).toEqual([
      { setNumber: 1, setType: "warmup", target: { weightKg: 40, reps: 10, durationSeconds: null, distanceM: null }, previous: null, saved: null },
      {
        setNumber: 2,
        setType: "normal",
        target: { weightKg: 60, reps: 8, durationSeconds: null, distanceM: null },
        previous: { weightKg: 60, reps: 7, durationSeconds: null, distanceM: null },
        saved: { weightKg: 60, reps: 9, durationSeconds: null, distanceM: null },
      },
      {
        setNumber: 3,
        setType: "normal",
        target: { weightKg: 60, reps: 8, durationSeconds: null, distanceM: null },
        previous: { weightKg: 60, reps: 6, durationSeconds: null, distanceM: null },
        saved: null,
      },
    ]);
  });

  it("shows extra sets that were logged beyond the plan, and planned sets without targets (first time)", () => {
    const [ex] = watchExercises([
      {
        ...base,
        targets: [],
        targetSets: 2,
        previous: [],
        saved: [{ id: "s5", exercise_slug: "barbell-bench-press", set_number: 4, weight_kg: 50, reps: 12, duration_seconds: null, distance_m: null, rpe: 8, set_type: "drop" }],
      },
    ]);
    expect(ex.sets.map((s) => [s.setNumber, s.setType, s.target, s.saved?.reps ?? null])).toEqual([
      [1, "normal", null, null],
      [2, "normal", null, null],
      [4, "drop", null, 12],
    ]);
  });

  it("keeps the order by position and passes superset groups through", () => {
    const list = watchExercises([
      { ...base, slug: "b", position: 2, supersetGroup: 1 },
      { ...base, slug: "a", position: 1, supersetGroup: 1 },
    ]);
    expect(list.map((e) => [e.slug, e.supersetGroup])).toEqual([
      ["a", 1],
      ["b", 1],
    ]);
  });
});
