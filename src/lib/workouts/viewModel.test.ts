import { describe, expect, it } from "vitest";
import { EXERCISES_BY_SLUG } from "@/lib/training/library";
import { EMPTY_BESTS } from "./records";
import { buildLoggerExercises, formatElapsed, liveStats, parseTargets } from "./viewModel";

const info = (slug: string) => EXERCISES_BY_SLUG.get(slug) ?? null;
const row = (over: Partial<Parameters<typeof buildLoggerExercises>[0]["rows"][number]> = {}) => ({
  id: "we1",
  position: 1,
  exercise_slug: "barbell-bench-press",
  target_sets: 3,
  rep_min: 6,
  rep_max: 10,
  rest_seconds: 150,
  superset_group: null,
  notes: null,
  targets: [1, 2, 3].map((n) => ({ setNumber: n, weightKg: 10, reps: 9 })),
  target_reason: "add_reps",
  target_note: "↑ +1 rep",
  ...over,
});

describe("buildLoggerExercises", () => {
  it("combines the stored targets, last session and bests", () => {
    const history = new Map([["barbell-bench-press", [{ date: "2026-11-30", isDeload: false, sets: [{ weightKg: 10, reps: 8, rpe: null, targetReps: null }] }]]]);
    const bests = new Map([["barbell-bench-press", { ...EMPTY_BESTS, heaviestKg: 10, bestE1RM: 12.7, bestSetVolume: 80 }]]);
    const [ex] = buildLoggerExercises({ rows: [row()], saved: [], history, bests, info });
    expect(ex).toMatchObject({
      id: "we1",
      name: "Barbell Bench Press",
      equipment: "barbell",
      trackingType: "weight_reps",
      targetSets: 3,
      reason: "add_reps",
      previous: [{ weightKg: 10, reps: 8 }],
      lastDate: "2026-11-30",
      bests: { heaviestKg: 10 },
    });
    expect(ex.targets).toHaveLength(3);
  });

  it("orders by position, attaches saved sets in order and includes sets without a row", () => {
    const saved = [
      { id: "s2", exercise_slug: "barbell-bench-press", set_number: 2, weight_kg: 10, reps: 9, duration_seconds: null, distance_m: null, rpe: null, set_type: "normal" as const },
      { id: "s1", exercise_slug: "barbell-bench-press", set_number: 1, weight_kg: 10, reps: 9, duration_seconds: null, distance_m: null, rpe: 8, set_type: "normal" as const },
      { id: "x1", exercise_slug: "push-up", set_number: 1, weight_kg: null, reps: 20, duration_seconds: null, distance_m: null, rpe: null, set_type: "normal" as const },
    ];
    const ex = buildLoggerExercises({
      rows: [row({ id: "b", position: 2, exercise_slug: "pull-up" }), row({ id: "a", position: 1 })],
      saved,
      history: new Map(),
      bests: new Map(),
      info,
    });
    expect(ex.map((e) => e.id)).toEqual(["a", "b", null]);
    expect(ex[0].saved.map((s) => s.id)).toEqual(["s1", "s2"]);
    expect(ex[2]).toMatchObject({ name: "Push-Up", trackingType: "bodyweight_reps", targetSets: 1, repMax: null, targets: [] });
  });

  it("pinned notes and warm-up rest: the workout's own warm-up rest, else the remembered one", () => {
    const prefs = new Map([
      ["barbell-bench-press", { note: "Grip on the rings", warmupRestSeconds: 45 }],
      ["pull-up", { note: null, warmupRestSeconds: 60 }],
    ]);
    const ex = buildLoggerExercises({
      rows: [row({ warmup_rest_seconds: null }), row({ id: "b", position: 2, exercise_slug: "pull-up", warmup_rest_seconds: 30 })],
      saved: [],
      history: new Map(),
      bests: new Map(),
      info,
      prefs,
    });
    expect(ex[0]).toMatchObject({ pinnedNote: "Grip on the rings", warmupRestSeconds: 45 });
    expect(ex[1]).toMatchObject({ pinnedNote: null, warmupRestSeconds: 30 });
    const [plain] = buildLoggerExercises({ rows: [row()], saved: [], history: new Map(), bests: new Map(), info });
    expect(plain.pinnedNote).toBeUndefined();
  });

  it("previous sets carry time and distance for those types", () => {
    const history = new Map([["plank", [{ date: "2026-11-30", isDeload: false, sets: [{ weightKg: 0, reps: 0, rpe: null, targetReps: null, durationSeconds: 45 }] }]]]);
    const [ex] = buildLoggerExercises({ rows: [row({ exercise_slug: "plank" })], saved: [], history, bests: new Map(), info });
    expect(ex.trackingType).toBe("duration");
    expect(ex.previous).toEqual([{ weightKg: 0, reps: 0, durationSeconds: 45, distanceM: null }]);
  });
});

describe("parseTargets", () => {
  it("keeps valid targets and drops junk", () => {
    expect(parseTargets([{ setNumber: 1, weightKg: null, reps: 10 }, { setNumber: "x" }, null, { setNumber: 2, weightKg: "9", reps: 1 }])).toEqual([
      { setNumber: 1, weightKg: null, reps: 10 },
    ]);
    expect(parseTargets("nope")).toEqual([]);
  });
  it("reads time and distance targets", () => {
    expect(parseTargets([{ setNumber: 1, weightKg: null, reps: null, durationSeconds: 45 }, { setNumber: 2, weightKg: null, reps: null, distanceM: 5000, durationSeconds: null }])).toEqual([
      { setNumber: 1, weightKg: null, reps: null, durationSeconds: 45 },
      { setNumber: 2, weightKg: null, reps: null, distanceM: 5000, durationSeconds: null },
    ]);
    expect(parseTargets([{ setNumber: 1, weightKg: null, reps: null, durationSeconds: "45" }])).toEqual([]);
  });
});

describe("liveStats / formatElapsed", () => {
  it("counts working sets and volume", () => {
    expect(liveStats([{ weightKg: 100, reps: 5, setType: "normal" }, { weightKg: 60, reps: 10, setType: "warmup" }, { weightKg: 80, reps: 8, setType: "drop" }])).toEqual({ setsDone: 2, volumeKg: 1140 });
  });
  it("timed, distance and reps-only sets count as done but add no volume; assistance isn't volume", () => {
    expect(
      liveStats([
        { durationSeconds: 60, setType: "normal", trackingType: "duration" },
        { distanceM: 5000, durationSeconds: 1500, setType: "normal", trackingType: "distance_duration" },
        { reps: 12, setType: "normal", trackingType: "bodyweight_reps" },
        { weightKg: 30, reps: 8, setType: "normal", trackingType: "assisted_bodyweight" },
        { weightKg: 10, reps: 8, setType: "normal", trackingType: "weighted_bodyweight" },
      ]),
    ).toEqual({ setsDone: 5, volumeKg: 80 });
  });
  it("formats elapsed time", () => {
    expect(formatElapsed(65)).toBe("1:05");
    expect(formatElapsed(3909)).toBe("1:05:09");
    expect(formatElapsed(-3)).toBe("0:00");
  });
});
