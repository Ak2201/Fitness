import { describe, expect, it } from "vitest";
import { makeWeighInSchema } from "./metrics";
import { checkSetValues, customExerciseSchema, finishWorkoutSchema, saveSetSchema } from "./workout";

const ID = "1b4e28ba-2fa1-11d2-883f-0016d3cca427";
const set = {
  workoutId: ID,
  exerciseSlug: "barbell-bench-press",
  position: 1,
  setNumber: 1,
  weightKg: 62.5,
  reps: 8,
  rpe: 8,
  setType: "normal",
};
const paths = (r: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) => (r.success ? [] : r.error!.issues.map((i) => i.path.join(".")));

describe("saveSetSchema", () => {
  it("accepts a normal set, bodyweight (0 kg) and no RPE", () => {
    expect(saveSetSchema.safeParse(set).success).toBe(true);
    expect(saveSetSchema.safeParse({ ...set, weightKg: 0, rpe: null }).success).toBe(true);
    expect(saveSetSchema.safeParse({ ...set, rpe: 7.5 }).success).toBe(true);
  });

  it("accepts custom exercises and every set type; defaults to a normal set", () => {
    expect(saveSetSchema.safeParse({ ...set, exerciseSlug: "custom-0a1b2c3d4e" }).success).toBe(true);
    for (const t of ["warmup", "normal", "drop", "failure"]) expect(saveSetSchema.safeParse({ ...set, setType: t }).success).toBe(true);
    expect(saveSetSchema.parse({ ...set, setType: undefined }).setType).toBe("normal");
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
    ["setType", { setType: "giant" }],
    ["exerciseSlug", { exerciseSlug: "custom-Bad Slug" }],
    ["durationSeconds", { durationSeconds: -1 }],
    ["durationSeconds", { durationSeconds: 1.5 }],
    ["durationSeconds", { durationSeconds: 86401 }],
    ["distanceM", { distanceM: -3 }],
    ["distanceM", { distanceM: 1_000_001 }],
  ])("rejects bad %s", (path, patch) => expect(paths(saveSetSchema.safeParse({ ...set, ...patch }))).toContain(path));

  it("accepts time and distance sets, and older queued sets without them", () => {
    expect(saveSetSchema.safeParse({ ...set, weightKg: null, reps: null, durationSeconds: 60 }).success).toBe(true);
    expect(saveSetSchema.safeParse({ ...set, weightKg: null, reps: null, durationSeconds: 1500, distanceM: 5000 }).success).toBe(true);
    const old = saveSetSchema.parse(set);
    expect(old).toMatchObject({ weightKg: 62.5, reps: 8, durationSeconds: null, distanceM: null });
  });
});

describe("checkSetValues", () => {
  const all = { weightKg: 20, reps: 8, durationSeconds: 60, distanceM: 500 };
  it("keeps what the type uses and drops the rest", () => {
    expect(checkSetValues("weight_reps", all)).toEqual({ ok: true, values: { weightKg: 20, reps: 8, durationSeconds: null, distanceM: null } });
    expect(checkSetValues("bodyweight_reps", { weightKg: 0, reps: 12 })).toEqual({ ok: true, values: { weightKg: null, reps: 12, durationSeconds: null, distanceM: null } });
    expect(checkSetValues("duration", all)).toEqual({ ok: true, values: { weightKg: null, reps: null, durationSeconds: 60, distanceM: null } });
  });
  it("an empty added or assisting weight means bodyweight (0)", () => {
    expect(checkSetValues("weighted_bodyweight", { reps: 8 })).toMatchObject({ ok: true, values: { weightKg: 0, reps: 8 } });
    expect(checkSetValues("assisted_bodyweight", { weightKg: null, reps: 8 })).toMatchObject({ ok: true, values: { weightKg: 0 } });
  });
  it.each([
    ["weight_reps", { reps: 8 }, "weightKg"],
    ["weight_reps", { weightKg: 50 }, "reps"],
    ["bodyweight_reps", { weightKg: 10 }, "reps"],
    ["duration", { reps: 30 }, "durationSeconds"],
    ["duration", { durationSeconds: 0 }, "durationSeconds"],
    ["distance_duration", {}, "distanceM"],
    ["weight_distance", { weightKg: 40 }, "distanceM"],
    ["weight_distance", { distanceM: 40 }, "weightKg"],
  ] as const)("%s needs %o → error on %s", (type, values, field) => {
    const r = checkSetValues(type, values);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.fieldErrors)).toContain(field);
  });
  it("a run can have distance only or time only", () => {
    expect(checkSetValues("distance_duration", { distanceM: 5000 }).ok).toBe(true);
    expect(checkSetValues("distance_duration", { durationSeconds: 1200 }).ok).toBe(true);
  });
});

describe("customExerciseSchema", () => {
  const base = { name: "Sled Push", primaryMuscle: "quads", equipment: "machine", mechanic: "compound" };
  it("defaults to weight and reps and accepts every tracking type", () => {
    expect(customExerciseSchema.parse(base).trackingType).toBe("weight_reps");
    expect(customExerciseSchema.parse({ ...base, trackingType: "weight_distance" }).trackingType).toBe("weight_distance");
    expect(customExerciseSchema.safeParse({ ...base, trackingType: "laps" }).success).toBe(false);
  });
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
  it("converts a weight typed in lb to kg", () => {
    const r = s.safeParse({ date: "2026-12-01", weight: 165, unit: "lb", bodyFatPct: null });
    expect(r.success && r.data.weightKg).toBe(74.84);
    expect(paths(s.safeParse({ date: "2026-12-01", weight: 40, unit: "lb", bodyFatPct: null }))).toContain("weightKg"); // 18 kg
    expect(paths(s.safeParse({ date: "2026-12-01", weight: 80, unit: "stone", bodyFatPct: null }))).toContain("weightKg");
  });
});

describe("statistics range and year", () => {
  it("accepts the five ranges and falls back to 30 days", async () => {
    const { statsRangeSchema, yearSchema } = await import("./workout");
    expect(["7", "30", "90", "365", "all"].map((r) => statsRangeSchema.parse(r))).toEqual(["7", "30", "90", "365", "all"]);
    expect(statsRangeSchema.parse("14")).toBe("30");
    expect(statsRangeSchema.parse(undefined)).toBe("30");
    expect(yearSchema.safeParse("2026").success).toBe(true);
    expect(yearSchema.safeParse("26").success).toBe(false);
    expect(yearSchema.safeParse("2026-01").success).toBe(false);
  });
});
