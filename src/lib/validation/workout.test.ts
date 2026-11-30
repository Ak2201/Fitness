import { describe, expect, it } from "vitest";
import { makeWeighInSchema } from "./metrics";
import { finishWorkoutSchema, saveSetSchema } from "./workout";

const ID = "1b4e28ba-2fa1-11d2-883f-0016d3cca427";
const set = {
  workoutId: ID,
  exerciseSlug: "barbell-bench-press",
  position: 1,
  setNumber: 1,
  weightKg: 62.5,
  reps: 8,
  rpe: 8,
  isWarmup: false,
  targetRepMin: 6,
  targetRepMax: 8,
};
const paths = (r: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) => (r.success ? [] : r.error!.issues.map((i) => i.path.join(".")));

describe("saveSetSchema", () => {
  it("accepts a normal set, bodyweight (0 kg) and no RPE", () => {
    expect(saveSetSchema.safeParse(set).success).toBe(true);
    expect(saveSetSchema.safeParse({ ...set, weightKg: 0, rpe: null }).success).toBe(true);
    expect(saveSetSchema.safeParse({ ...set, rpe: 7.5 }).success).toBe(true);
  });

  it.each([
    ["exerciseSlug", { exerciseSlug: "made-up-lift" }],
    ["weightKg", { weightKg: -5 }],
    ["weightKg", { weightKg: 1200 }],
    ["reps", { reps: 8.5 }],
    ["reps", { reps: 101 }],
    ["rpe", { rpe: 4 }],
    ["rpe", { rpe: 7.3 }],
    ["setNumber", { setNumber: 0 }],
    ["workoutId", { workoutId: "nope" }],
    ["targetRepMax", { targetRepMin: 10, targetRepMax: 8 }],
  ])("rejects bad %s", (path, patch) => expect(paths(saveSetSchema.safeParse({ ...set, ...patch }))).toContain(path));
});

describe("finishWorkoutSchema", () => {
  it("notes are optional and capped", () => {
    expect(finishWorkoutSchema.safeParse({ workoutId: ID }).success).toBe(true);
    expect(finishWorkoutSchema.safeParse({ workoutId: ID, notes: "x".repeat(501) }).success).toBe(false);
  });
});

describe("weigh-in", () => {
  const s = makeWeighInSchema("2026-12-01");
  it("accepts a weigh-in with or without body fat", () => {
    expect(s.safeParse({ date: "2026-12-01", weightKg: 79.4, bodyFatPct: null }).success).toBe(true);
    expect(s.safeParse({ date: "2026-11-20", weightKg: 79.4, bodyFatPct: 18 }).success).toBe(true);
  });
  it.each([
    ["date", { date: "2026-12-05" }],
    ["date", { date: "2024-01-01" }],
    ["weightKg", { weightKg: 20 }],
    ["bodyFatPct", { bodyFatPct: 80 }],
  ])("rejects bad %s", (path, patch) => expect(paths(s.safeParse({ date: "2026-12-01", weightKg: 79, bodyFatPct: null, ...patch }))).toContain(path));
});
