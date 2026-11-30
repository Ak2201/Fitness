import { describe, expect, it } from "vitest";
import { defaultProgression } from "@/lib/training/progression";
import { buildLoggerExercises } from "./viewModel";

const planned = [
  { exercise_slug: "barbell-bench-press", position: 1, sets: 4, rep_min: 6, rep_max: 8, rest_seconds: 150 },
  { exercise_slug: "barbell-back-squat", position: 2, sets: 4, rep_min: 6, rep_max: 8, rest_seconds: 150 },
  { exercise_slug: "dumbbell-lateral-raise", position: 3, sets: 3, rep_min: 10, rep_max: 15, rest_seconds: 75 },
];
const lastTime = new Map([
  ["barbell-bench-press", { date: "2026-11-23", sets: [{ weightKg: 80, reps: 8 }, { weightKg: 80, reps: 8 }] }],
  ["barbell-back-squat", { date: "2026-11-24", sets: [{ weightKg: 100, reps: 8 }, { weightKg: 100, reps: 6 }] }],
]);
const rule = defaultProgression("intermediate");

describe("buildLoggerExercises", () => {
  it("suggests +2.5 kg upper / repeat when reps were missed / nothing the first time", () => {
    const ex = buildLoggerExercises({ planned, saved: [], lastTime, rule, isDeload: false });
    expect(ex.map((e) => [e.name, e.suggestion])).toEqual([
      ["Barbell Bench Press", { weightKg: 82.5, reason: "increase" }],
      ["Barbell Back Squat", { weightKg: 100, reason: "repeat" }],
      ["Dumbbell Lateral Raise", { weightKg: null, reason: "first_time" }],
    ]);
    expect(ex[0].lastTime?.date).toBe("2026-11-23");
    expect(ex[0].targetSets).toBe(4);
  });

  it("deload week: half the sets, about 90% of the weight", () => {
    const ex = buildLoggerExercises({ planned, saved: [], lastTime, rule, isDeload: true });
    expect(ex[0]).toMatchObject({ targetSets: 2, suggestion: { weightKg: 72.5 } });
    expect(ex[2]).toMatchObject({ targetSets: 2, suggestion: { weightKg: null } });
  });

  it("attaches saved sets in order and includes exercises outside the plan", () => {
    const saved = [
      { id: "s2", exercise_slug: "barbell-bench-press", set_number: 2, weight_kg: 82.5, reps: 7, rpe: 9 },
      { id: "s1", exercise_slug: "barbell-bench-press", set_number: 1, weight_kg: 82.5, reps: 8, rpe: 8 },
      { id: "x1", exercise_slug: "push-up", set_number: 1, weight_kg: 0, reps: 20, rpe: null },
    ];
    const ex = buildLoggerExercises({ planned, saved, lastTime, rule, isDeload: false });
    expect(ex[0].saved.map((s) => s.id)).toEqual(["s1", "s2"]);
    expect(ex.at(-1)).toMatchObject({ name: "Push-Up", targetSets: 1, repMax: null });
  });
});
