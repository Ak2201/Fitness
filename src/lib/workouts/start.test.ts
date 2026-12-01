import { describe, expect, it } from "vitest";
import { defaultProgression } from "@/lib/training/progression";
import { EXERCISES_BY_SLUG } from "@/lib/training/library";
import type { PastSession } from "@/lib/training/overload";
import { workoutExerciseRows } from "./start";

const info = (slug: string) => EXERCISES_BY_SLUG.get(slug) ?? null;
const planned = [
  { exercise_slug: "barbell-bench-press", position: 1, sets: 3, rep_min: 6, rep_max: 10, rest_seconds: 150 },
  { exercise_slug: "dumbbell-lateral-raise", position: 2, sets: 3, rep_min: 10, rep_max: 15, rest_seconds: 75 },
];
const past = (sets: [number, number][]): PastSession => ({ date: "2026-11-30", isDeload: false, sets: sets.map(([w, r]) => ({ weightKg: w, reps: r, rpe: null, targetReps: null })) });
const rule = defaultProgression("intermediate");

describe("workoutExerciseRows", () => {
  it("decides each exercise's set targets on the server from history", () => {
    const rows = workoutExerciseRows({
      planned,
      history: new Map([["barbell-bench-press", [past([[10, 8], [10, 8], [10, 8]])]]]),
      rule,
      isDeload: false,
      prefs: new Map(),
      info,
    });
    expect(rows[0]).toMatchObject({
      position: 1,
      exercise_slug: "barbell-bench-press",
      target_sets: 3,
      rep_min: 6,
      rep_max: 10,
      rest_seconds: 150,
      target_reason: "add_reps",
      targets: [1, 2, 3].map((n) => ({ setNumber: n, weightKg: 10, reps: 9 })),
    });
    expect(rows[1]).toMatchObject({ target_reason: "first_time", targets: [1, 2, 3].map((n) => ({ setNumber: n, weightKg: null, reps: 15 })) });
    expect(rows[0].target_note).toMatch(/\+1 rep/);
  });

  it("uses your own rest time and weight step for an exercise", () => {
    const rows = workoutExerciseRows({
      planned: planned.slice(0, 1),
      history: new Map([["barbell-bench-press", [past([[60, 10], [60, 10], [60, 10]])]]]),
      rule,
      isDeload: false,
      prefs: new Map([["barbell-bench-press", { restSeconds: 200, incrementKg: 5 }]]),
      info,
    });
    expect(rows[0]).toMatchObject({ rest_seconds: 200, target_reason: "add_weight" });
    expect(rows[0].targets[0]).toEqual({ setNumber: 1, weightKg: 65, reps: 6 });
  });

  it("deload week: fewer sets and lighter targets", () => {
    const rows = workoutExerciseRows({
      planned: planned.slice(0, 1),
      history: new Map([["barbell-bench-press", [past([[100, 8], [100, 8], [100, 8]])]]]),
      rule,
      isDeload: true,
      prefs: new Map(),
      info,
    });
    expect(rows[0]).toMatchObject({ target_sets: 2, target_reason: "deload" });
    expect(rows[0].targets[0].weightKg).toBe(90);
  });

  it("unknown exercise info falls back to sensible defaults", () => {
    const rows = workoutExerciseRows({
      planned: [{ exercise_slug: "custom-abc", position: 1, sets: 3, rep_min: 8, rep_max: 12, rest_seconds: 90 }],
      history: new Map(),
      rule: null,
      isDeload: false,
      prefs: new Map(),
      info: () => null,
    });
    expect(rows[0]).toMatchObject({ target_reason: "first_time", target_sets: 3 });
  });

  it("plans in pounds when the user logs in lb, and follows each exercise's tracking type", () => {
    const lb = (n: number) => Math.round(n * 0.45359237 * 100) / 100;
    const rows = workoutExerciseRows({
      planned: [
        { exercise_slug: "barbell-bench-press", position: 1, sets: 3, rep_min: 6, rep_max: 10, rest_seconds: 150 },
        { exercise_slug: "plank", position: 2, sets: 3, rep_min: 10, rep_max: 15, rest_seconds: 60 },
        { exercise_slug: "push-up", position: 3, sets: 3, rep_min: 8, rep_max: 12, rest_seconds: 60 },
      ],
      history: new Map([
        ["barbell-bench-press", [past([[lb(135), 10], [lb(135), 10], [lb(135), 10]])]],
        ["plank", [{ date: "2026-11-30", isDeload: false, sets: [{ weightKg: 0, reps: 0, rpe: null, targetReps: null, durationSeconds: 40 }] }]],
      ]),
      rule,
      isDeload: false,
      prefs: new Map(),
      info,
      units: { weight: "lb", distance: "mi" },
    });
    expect(rows[0].targets[0]).toEqual({ setNumber: 1, weightKg: lb(140), reps: 6 });
    expect(rows[0].target_note).toMatch(/\+5 lb/);
    expect(rows[1]).toMatchObject({ target_reason: "add_time", targets: [1, 2, 3].map((n) => ({ setNumber: n, weightKg: null, reps: null, durationSeconds: 45 })) });
    expect(rows[2].targets[0]).toEqual({ setNumber: 1, weightKg: null, reps: 12 });
  });
});
